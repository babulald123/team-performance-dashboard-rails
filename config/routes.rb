require "sidekiq/web"
require 'sidekiq/cron/web'


Rails.application.routes.draw do
  devise_for :users,
             controllers: { omniauth_callbacks: "users/omniauth_callbacks" },
             skip: [:registrations]
  root "dashboard#index"
  get "dashboard/data", to: "dashboard#data"
  post "dashboard/reminders", to: "dashboard#reminders"
  resources :users, only: [:index, :new, :create]

  authenticate :user, ->(u) { u.admin? } do
    mount Sidekiq::Web => "/sidekiq"
  end
end
