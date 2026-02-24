require "json"

class StatusSyncService
  def initialize(api_url: ENV.fetch("STATUS_API_URL", nil), client: Faraday)
    @api_url = api_url
    @client = client
  end

  def call
    return { ok: false, message: "STATUS_API_URL not configured" } if @api_url.blank?

    payload = fetch_payload
    rows = extract_rows(payload)
    holidays = extract_holidays(payload)
    import_holidays(holidays)
    import_rows(rows)

    { ok: true, rows: rows.size, holidays: holidays.size }
  rescue StandardError => e
    Rails.logger.error("StatusSyncService failed: #{e.message}")
    { ok: false, message: e.message }
  end

  private

  def fetch_payload
    response = @client.get(@api_url)
    response = follow_redirect(response)
    raise "HTTP #{response.status}" unless response.success?

    JSON.parse(response.body)
  end

  def follow_redirect(response)
    return response unless response.status.to_i.between?(300, 399)
    location = response.headers["location"]
    return response if location.blank?

    @client.get(location)
  end

  def extract_rows(payload)
    return payload if payload.is_a?(Array)

    payload["rows"] || payload["data"] || payload["submissions"] || []
  end

  def extract_holidays(payload)
    return [] unless payload.is_a?(Hash)

    payload["holidays"] || []
  end

  def import_holidays(holidays)
    holidays.each do |value|
      date = parse_date(value)
      next unless date

      Holiday.find_or_create_by!(date: date)
    end
  end

  def import_rows(rows)
    rows.each do |row|
      normalized = normalize_keys(row)
      email = normalized["email address"].to_s.strip.downcase
      name = normalized["your name"].to_s.strip
      next if email.blank? || name.blank?

      submitted_on = parse_date(normalized["date of status"]) || parse_date(normalized["timestamp"])
      next unless submitted_on

      member = TeamMember.find_or_initialize_by(email: email)
      member.name = name
      member.save! if member.changed?

      submission = Submission.find_or_initialize_by(team_member: member, submitted_on: submitted_on)
      submission.assign_attributes(
        submitted_at: parse_time(normalized["timestamp"]),
        project_name: normalized["project name"].to_s,
        yesterday_task: normalized["yesterday's task"].to_s,
        today_task: normalized["today's task"].to_s,
        tomorrow_task: normalized["tomorrow's task (optional)"].to_s,
        blockers: (normalized["blocker(s)"] || normalized["blocker"]).to_s,
        prs_raised: normalized["prs raised (if any)"].to_s,
        scrum_master: normalized["are you scrum master?"].to_s.downcase == "yes",
        word_count: word_count_for(normalized),
        raw_payload: row
      )
      submission.save! if submission.changed?
    end
  end

  def normalize_keys(row)
    row.each_with_object({}) do |(key, value), memo|
      normalized = key.to_s.downcase.strip.gsub(/[’']/, "'").gsub(/\s+/, " ")
      memo[normalized] = value
    end
  end

  def parse_date(value)
    return value if value.is_a?(Date)
    return value.to_date if value.is_a?(Time) || value.is_a?(DateTime)
    return if value.blank?

    Date.parse(value.to_s)
  rescue ArgumentError
    nil
  end

  def parse_time(value)
    return value if value.is_a?(Time)
    return value.to_time if value.is_a?(DateTime)
    return if value.blank?

    Time.zone.parse(value.to_s)
  rescue ArgumentError
    nil
  end

  def word_count_for(normalized)
    content = [
      normalized["yesterday's task"],
      normalized["today's task"],
      normalized["tomorrow's task (optional)"],
      normalized["blocker(s)"],
      normalized["prs raised (if any)"]
    ].compact.join(" ")
    content.split(/\s+/).length
  end
end
