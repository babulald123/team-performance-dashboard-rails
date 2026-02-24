class SyncSubmissionsJob < ApplicationJob
  queue_as :sync

  def perform
    StatusSyncService.new.call
  end
end
