# АйТочка

Клиентская часть веб-приложения магазина техники Apple (проект по производственной практике).

## Структура

- `public/index.html` — главная страница
- `public/catalog.html` — каталог категорий
- `public/iphone17.html` — каталог iPhone 17
- `public/black17promax.html` — страница товара
- `public/cabinet.html` — личный кабинет (корзина и заказы)
- `public/styles/main.css` — стили
- `public/js/app.js` — клиентская логика (сессия, корзина, заказы, localStorage)
- `public/js/slider.js` — слайдер товара
- `public/images/` — изображения

## Запуск

### Вариант 1 (быстро, без зависимостей)
Открыть `public/index.html` через локальный статический сервер (например):

```bash
npx serve public
```

### Вариант 2 (как приложение)
```bash
npm install
npm start
```

После запуска открыть http://localhost:3000

## Примечание

Данные авторизации, корзины и заказов хранятся в `localStorage` браузера (клиентская реализация без сервера БД).
