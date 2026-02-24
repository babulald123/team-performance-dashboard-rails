class CreateTeamMembers < ActiveRecord::Migration[7.0]
  def change
    create_table :team_members do |t|
      t.string :name, null: false
      t.citext :email, null: false
      t.string :role
      t.boolean :active, null: false, default: true

      t.timestamps
    end

    add_index :team_members, :email, unique: true
  end
end
