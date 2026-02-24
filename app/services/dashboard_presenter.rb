class DashboardPresenter
  def initialize(team_members, submissions, working_days)
    @team_members = team_members
    @submissions = submissions
    @working_days = working_days
    @submissions_by_member = submissions.group_by(&:team_member_id)
  end

  def as_json
    latest_date = @working_days.last
    members = @team_members.map do |member|
      person_submissions = @submissions_by_member[member.id] || []
      submitted_dates = person_submissions.map(&:submitted_on).uniq.sort
      submission_rate = rate(submitted_dates.count, @working_days.count)
      consistency_score = consistency(submitted_dates)
      streaks = streaks_for(submitted_dates)
      weekly_rate = recent_rate(submitted_dates, 7)
      monthly_rate = recent_rate(submitted_dates, 30)

      performance_score = score(
        submission_rate: submission_rate,
        consistency_score: consistency_score,
        streak: streaks[:longest]
      )

      {
        id: member.id,
        name: member.name,
        email: member.email,
        role: member.role,
        submission_rate: submission_rate,
        weekly_rate: weekly_rate,
        monthly_rate: monthly_rate,
        consistency_score: consistency_score,
        streak: streaks[:longest],
        current_streak: streaks[:current],
        performance_score: performance_score,
        word_count_avg: average(person_submissions.map(&:word_count)),
        submitted_dates: submitted_dates
      }
    end

    best = members.max_by { |m| m[:performance_score] }
    top_streak = members.max_by { |m| m[:streak] }
    todays_count = @submissions.count { |s| s.submitted_on == latest_date }

    {
      meta: {
        start_date: @working_days.first,
        end_date: @working_days.last,
        latest_date: latest_date,
        working_days: @working_days
      },
      summary: {
        team_rate: rate(@submissions.count, @working_days.count * @team_members.count),
        todays_count: todays_count,
        best_performer_id: best&.dig(:id),
        non_compliant_ids: members.select { |m| m[:submission_rate] < 70 }.map { |m| m[:id] },
        top_streak_id: top_streak&.dig(:id)
      },
      members: members,
      submissions: @submissions.map do |submission|
        {
          team_member_id: submission.team_member_id,
          submitted_on: submission.submitted_on,
          project_name: submission.project_name,
          today_task: submission.today_task
        }
      end
    }
  end

  private

  def rate(numerator, denominator)
    return 0 if denominator.to_i.zero?
    (numerator.to_f / denominator) * 100
  end

  def consistency(submitted_dates)
    return 0 if submitted_dates.empty? || @working_days.empty?

    weeks = Hash.new { |hash, key| hash[key] = [] }
    @working_days.each do |day|
      weeks[week_key(day)] << day
    end

    weekly_rates = weeks.values.map do |days|
      count = days.count { |day| submitted_dates.include?(day) }
      rate(count, days.length)
    end

    mean = average(weekly_rates)
    variance = average(weekly_rates.map { |r| (r - mean)**2 })
    stddev = Math.sqrt(variance)

    [[100 - stddev * 1.2, 0].max, 100].min
  end

  def streaks_for(submitted_dates)
    longest = 0
    current = 0

    @working_days.each do |day|
      if submitted_dates.include?(day)
        current += 1
        longest = [longest, current].max
      else
        current = 0
      end
    end

    active = 0
    @working_days.reverse_each do |day|
      break unless submitted_dates.include?(day)
      active += 1
    end

    { longest: longest, current: active }
  end

  def recent_rate(submitted_dates, window)
    recent_days = @working_days.last(window)
    return 0 if recent_days.empty?
    count = recent_days.count { |day| submitted_dates.include?(day) }
    rate(count, recent_days.length)
  end

  def score(submission_rate:, consistency_score:, streak:)
    streak_score = [streak * 6, 100].min
    (submission_rate * 0.7 + consistency_score * 0.2 + streak_score * 0.1).round(2)
  end

  def average(values)
    return 0 if values.empty?
    values.compact.sum.to_f / values.compact.size
  end

  def week_key(date)
    date - ((date.wday + 6) % 7)
  end
end
