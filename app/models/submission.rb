class Submission < ApplicationRecord
  belongs_to :team_member

  validates :submitted_on, presence: true
end
