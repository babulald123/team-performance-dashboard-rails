class ReminderTriggerService
  def initialize(email = nil, reminder_url: ENV.fetch("REMINDER_URL", nil), client: Faraday)
    @email = email
    @reminder_url = reminder_url
    @client = client
  end

  def call
    return { ok: false, message: "REMINDER_URL not configured" } if @reminder_url.blank?

    params = { action: @email.present? ? "single" : "all" }
    params[:email] = @email if @email.present?

    response = @client.get(@reminder_url, params)
    return { ok: true, message: "Reminder triggered" } if response.success?

    { ok: false, message: "Reminder request failed (HTTP #{response.status})" }
  rescue StandardError => e
    { ok: false, message: e.message }
  end
end
