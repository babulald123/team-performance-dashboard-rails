class WorkingDaysService
  def initialize(start_date, end_date)
    @start_date = start_date
    @end_date = end_date
  end

  def dates
    holiday_dates = Holiday.pluck(:date).to_set
    (@start_date..@end_date).select do |date|
      weekday?(date) && !holiday_dates.include?(date)
    end
  end

  private

  def weekday?(date)
    !date.saturday? && !date.sunday?
  end
end
