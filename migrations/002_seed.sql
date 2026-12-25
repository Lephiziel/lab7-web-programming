INSERT INTO genres(name) VALUES ('Художественная литература'), ('Фантастика'), ('Нон-фикшн'), ('Классика'), ('Детектив');
INSERT INTO books(title, author, genre_id, status, pages, pages_read)
SELECT v.title, v.author, g.id, v.status, v.pages, v.pages_read
FROM (VALUES
 ('1984', 'Джордж Оруэлл', 'Классика', 'finished', 328, 328),
 ('Дюна', 'Фрэнк Герберт', 'Фантастика', 'reading', 640, 218),
 ('Атомные привычки', 'Джеймс Клир', 'Нон-фикшн', 'reading', 320, 96),
 ('Цветы для Элджернона', 'Дэниел Киз', 'Художественная литература', 'planned', 320, 0),
 ('Убийство в Восточном экспрессе', 'Агата Кристи', 'Детектив', 'planned', 256, 0),
 ('Маленький принц', 'Антуан де Сент-Экзюпери', 'Классика', 'finished', 96, 96)
) AS v(title, author, genre, status, pages, pages_read)
JOIN genres g ON g.name = v.genre;
