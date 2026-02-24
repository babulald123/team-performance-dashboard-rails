# Team Performance Dashboard (Rails)

Production-ready Rails app for daily status submissions, analytics, and reminders.

## Requirements
- Ruby 3.1
- PostgreSQL
- Redis (for Sidekiq)

## Setup
```bash
cd /Users/babulal/rails_work/team-performance-dashboard-rails
bundle install
bin/rails db:create db:migrate db:seed
```

## Environment Variables
```bash
export STATUS_API_URL="https://script.google.com/macros/s/AKfycbyF2hHG9vA5EEXDQiefP75RahOvjkJoDI63JSVt671OSBX-1nMzEcnFPn_SLzJL4wPD/exec"
export REMINDER_URL="https://script.google.com/macros/s/AKfycbzCVzyfQO61WvgjpMJk7JAFEZsQ8xCihrfdFqmupXCrFiUrTbXqxgtX4EbKzUlXtM-p/exec"
export GOOGLE_CLIENT_ID="your-google-client-id"
export GOOGLE_CLIENT_SECRET="your-google-client-secret"
export ADMIN_EMAIL="admin@example.com"
export ADMIN_PASSWORD="ChangeMe123!"
export APP_HOST="your-domain.com"
export SMTP_ADDRESS="smtp.sendgrid.net"
export SMTP_PORT="587"
export SMTP_USERNAME="apikey"
export SMTP_PASSWORD="your-api-key"
export SMTP_AUTH="plain"
export SMTP_STARTTLS="true"
export FORCE_SSL="true"
```

## Run Locally
```bash
bin/rails server
```

## Background Jobs
```bash
bundle exec sidekiq -C config/sidekiq.yml
```

Sidekiq cron runs `SyncSubmissionsJob` hourly via `config/schedule.yml`.

## Run With ngrok
```bash
ngrok http 3000
```

Update your Google OAuth redirect URI to:
```
https://YOUR_NGROK_HOST/users/auth/google_oauth2/callback
```

Rails already allows ngrok hosts in development.

## Security Notes
- Admin creates users. Self-signup is disabled.
- Google OAuth2 is enabled for SSO.
- Use real SMTP credentials for password reset emails in production.
