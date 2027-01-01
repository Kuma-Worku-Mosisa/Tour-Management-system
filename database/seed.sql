USE tour_management;

SET FOREIGN_KEY_CHECKS = 1;

-- Demo passwords are bcrypt hashes of: Demo1234!
-- The plaintext password is included only in this comment and is never inserted.

INSERT INTO users (full_name, email, password_hash, phone, country, role, status)
VALUES
  ('System Administrator', 'admin@tourmanagement.local', '$2b$10$rU.35Sg/yRyIyurPVwhLje4mn3EqMluBj3a2B96FUkfxkVyOHJLwy', '+10000000001', 'Ethiopia', 'Admin', 'Active'),
  ('Mekdes Guide', 'mekdes.guide@tourmanagement.local', '$2b$10$rU.35Sg/yRyIyurPVwhLje4mn3EqMluBj3a2B96FUkfxkVyOHJLwy', '+10000000002', 'Ethiopia', 'Manager', 'Active'),
  ('Selam Tourist', 'selam.customer@tourmanagement.local', '$2b$10$rU.35Sg/yRyIyurPVwhLje4mn3EqMluBj3a2B96FUkfxkVyOHJLwy', '+10000000003', 'Ethiopia', 'Customer', 'Active')
ON DUPLICATE KEY UPDATE full_name = VALUES(full_name);

INSERT INTO guide_profiles (user_id, license_number, languages, experience_years, specialization, biography)
SELECT id, 'GDL-DEMO-001', 'Amharic, English', 8, 'Cultural and historical tours', 'Demonstration guide profile for the Tour Management System.'
FROM users WHERE email = 'mekdes.guide@tourmanagement.local';

INSERT INTO places (name, country, city, category, short_description, description, image_url)
VALUES
  ('Rock-Hewn Churches', 'Ethiopia', 'Lalibela', 'Historical', 'Ancient monolithic churches.', 'A demonstration destination for Lalibela historical tours.', ''),
  ('Lake Tana', 'Ethiopia', 'Bahir Dar', 'Nature', 'Large lake with island monasteries.', 'A demonstration destination for nature and cultural tours.', ''),
  ('Danakil Depression', 'Ethiopia', 'Semera', 'Adventure', 'A dramatic volcanic landscape.', 'A demonstration destination for experienced adventure travellers.', '');

INSERT INTO partner_services (service_type, provider_group, base_url, priority, active, adapter_name, contract_status)
VALUES
  ('Hotel', 'Not agreed', 'http://127.0.0.1:8081/mock/hotels', 10, TRUE, 'HotelMockAdapter', 'Mock'),
  ('Restaurant', 'Not agreed', 'http://127.0.0.1:8081/mock/restaurants', 10, TRUE, 'RestaurantMockAdapter', 'Mock'),
  ('Taxi', 'Not agreed', 'http://127.0.0.1:8081/mock/taxis', 10, TRUE, 'TaxiMockAdapter', 'Mock'),
  ('Tour', 'Group 1 / 5 pending', 'http://127.0.0.1:8081/mock/tours', 10, TRUE, 'TourMockAdapter', 'Mock');
