-- АйТочка (Aitochka) - MySQL schema
-- Run: npm run db:init
-- Важно: на Windows без --default-character-set=utf8mb4 текст сохранится в двойной кодировке.

CREATE DATABASE IF NOT EXISTS aitochka_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE aitochka_db;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS users;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone VARCHAR(30) DEFAULT '',
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(100) NOT NULL UNIQUE,
  description VARCHAR(255) DEFAULT ''
) ENGINE=InnoDB;

CREATE TABLE products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category_id INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  price DECIMAL(10,2) NOT NULL,
  image VARCHAR(255) NOT NULL,
  stock INT NOT NULL DEFAULT 10,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  status ENUM('Новый', 'В обработке', 'Отправлен', 'Выполнен', 'Отменён') NOT NULL DEFAULT 'Новый',
  total DECIMAL(10,2) NOT NULL DEFAULT 0,
  customer_name VARCHAR(100) NOT NULL,
  customer_phone VARCHAR(30) DEFAULT '',
  customer_address VARCHAR(255) DEFAULT '',
  comment VARCHAR(500) DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  price DECIMAL(10,2) NOT NULL,
  CONSTRAINT fk_items_order FOREIGN KEY (order_id) REFERENCES orders(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_items_product FOREIGN KEY (product_id) REFERENCES products(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token VARCHAR(64) NOT NULL UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- Seed categories
INSERT INTO categories (name, slug, description) VALUES
('iPhone 17', 'iphone-17', 'Линейка iPhone 17'),
('iPhone 16', 'iphone-16', 'Линейка iPhone 16'),
('iPad', 'ipad', 'Планшеты Apple iPad'),
('Mac', 'mac', 'Ноутбуки и компьютеры Mac'),
('Watch', 'watch', 'Apple Watch'),
('AirPods', 'airpods', 'Наушники Apple AirPods');

-- Seed products
INSERT INTO products (category_id, name, description, price, image, stock) VALUES
(1, 'iPhone 17 Pro Max 2TB Deep Blue (Тёмно-синий) SIM', 'Флагманский iPhone 17 Pro Max с накопителем 2TB в цвете Deep Blue. Чип A19 Pro, титановый корпус, продвинутая камера.', 208990.00, '/images/17promaxDEEP.jpg', 10),
(1, 'iPhone 17 Pro Max 2TB Cosmic Orange (Космический оранжевый) SIM', 'Флагманский iPhone 17 Pro Max с накопителем 2TB в цвете Cosmic Orange. Яркий дизайн и максимальная производительность.', 208990.00, '/images/17promaxORANGE.jpg', 10),
(1, 'iPhone 17 Pro Max 2TB Silver (Серебристый) SIM', 'Флагманский iPhone 17 Pro Max с накопителем 2TB в цвете Silver. Классический премиальный стиль.', 208990.00, '/images/17promaxSILVER.jpg', 10),
(1, 'iPhone 17 512GB Sage (Зелёный) SIM', 'iPhone 17 512GB в свежем оттенке Sage. Мощный чип A19, отличный дисплей и камера.', 113990.00, '/images/17SAGE.jpg', 15),
(1, 'iPhone 17 512GB Black (Чёрный) SIM', 'iPhone 17 512GB в классическом чёрном цвете. Стиль и производительность на каждый день.', 113990.00, '/images/17BLACK.jpg', 15),
(1, 'iPhone 17 512GB White (Белый) SIM', 'iPhone 17 512GB в элегантном белом цвете. Универсальный выбор для любого стиля.', 113990.00, '/images/17WHITE.jpg', 15),
(2, 'iPhone 16 128GB Black (Чёрный) SIM', 'iPhone 16 с накопителем 128GB в чёрном цвете. Чип A18, камера 48 Мп.', 69990.00, '/images/KATEG5.png', 12),
(3, 'iPad Air 11 M3 128GB Wi-Fi', 'iPad Air 11 дюймов на чипе M3. Лёгкий, мощный, с дисплеем Liquid Retina.', 59990.00, '/images/KATEG6.png', 8),
(4, 'MacBook Air 13 M4 16GB/256GB', 'MacBook Air 13 на чипе M4. Тихий, быстрый и автономный ноутбук.', 109990.00, '/images/KATEG3.png', 6),
(5, 'Apple Watch Series 11 42mm', 'Apple Watch Series 42 мм с GPS. Мониторинг здоровья и спорта.', 39990.00, '/images/KATEEG2.png', 10),
(6, 'AirPods Pro 3 USB-C', 'Беспроводные наушники AirPods Pro 3 с активным шумоподавлением.', 24990.00, '/images/KATEG4.png', 20);

-- Администратор создаётся автоматически при первом запуске сервера (server.js → ensureAdmin()).
-- Логин: admin@aitochka.ru / admin123
