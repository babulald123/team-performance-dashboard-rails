admin_email = ENV.fetch("ADMIN_EMAIL", "admin@example.com")
admin_password = ENV.fetch("ADMIN_PASSWORD", "ChangeMe123!")

User.find_or_create_by!(email: admin_email) do |user|
  user.name = "Admin"
  user.password = admin_password
  user.role = :admin
end
