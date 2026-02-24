class CreateHolidays < ActiveRecord::Migration[7.0]
  def change
    create_table :holidays do |t|
      t.date :date, null: false
      t.string :name

      t.timestamps
    end

    add_index :holidays, :date, unique: true
  end
end
