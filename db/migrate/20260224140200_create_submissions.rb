class CreateSubmissions < ActiveRecord::Migration[7.0]
  def change
    create_table :submissions do |t|
      t.references :team_member, null: false, foreign_key: true
      t.date :submitted_on, null: false
      t.datetime :submitted_at
      t.string :project_name
      t.text :yesterday_task
      t.text :today_task
      t.text :tomorrow_task
      t.text :blockers
      t.string :prs_raised
      t.boolean :scrum_master, null: false, default: false
      t.integer :word_count
      t.jsonb :raw_payload

      t.timestamps
    end

    add_index :submissions, [:team_member_id, :submitted_on], unique: true
  end
end
