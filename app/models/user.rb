class User < ApplicationRecord
  enum role: { admin: 0, manager: 1, member: 2 }

  before_validation :normalize_email

  # Include default devise modules. Others available are:
  # :confirmable, :lockable, :timeoutable, :trackable
  devise :database_authenticatable, :recoverable, :rememberable, :validatable,
         :omniauthable, omniauth_providers: [:google_oauth2]

  validates :name, presence: true

  def self.from_omniauth(auth)
    user = find_by(provider: auth.provider, uid: auth.uid) || find_by(email: auth.info.email)
    return nil unless user

    user.provider = auth.provider
    user.uid = auth.uid
    user.email = auth.info.email
    user.name = auth.info.name
    user.save! if user.changed?
    user
  end

  private

  def normalize_email
    self.email = email.to_s.downcase.strip
  end
end
