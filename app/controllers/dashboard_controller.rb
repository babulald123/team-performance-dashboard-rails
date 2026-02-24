class DashboardController < ApplicationController
  protect_from_forgery with: :exception
  before_action :authenticate_user!
  before_action :authorize_reminders!, only: :reminders

  def index
  end

  def data
    range = date_range
    team_members = TeamMember.where(active: true).order(:name)
    working_days = WorkingDaysService.new(range[:start], range[:end]).dates

    submissions = Submission
      .where(submitted_on: range[:start]..range[:end])
      .includes(:team_member)

    render json: DashboardPresenter.new(team_members, submissions, working_days).as_json
  end

  def reminders
    target = params[:email].presence
    result = ReminderTriggerService.new(target).call
    render json: result, status: result[:ok] ? :ok : :unprocessable_entity
  end

  private

  def date_range
    start_date = params[:start_date].presence
    end_date = params[:end_date].presence

    end_date = end_date ? Date.parse(end_date) : Date.current
    start_date = start_date ? Date.parse(start_date) : end_date.beginning_of_month

    { start: start_date, end: end_date }
  end

  def authorize_reminders!
    return if current_user&.admin? || current_user&.manager?

    render json: { ok: false, message: "Not authorized" }, status: :forbidden
  end
end
