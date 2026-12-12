const image = name => new URL(`../public/images/${name}.svg`, import.meta.url).href;
export const categories = {
  games: { label: 'Игры', singular: 'Игра', action: 'Поиграть', done: 'Пройдено', hint: 'Во что поиграем?', image: image('game') },
  movies: { label: 'Фильмы', singular: 'Фильм', action: 'Посмотреть', done: 'Просмотрено', hint: 'Что посмотрим?', image: image('cinema') },
  books: { label: 'Книги', singular: 'Книга', action: 'Прочитать', done: 'Прочитано', hint: 'Название, автор или ISBN книги', image: image('book') },
  places: { label: 'Места', singular: 'Место', action: 'Посетить', done: 'Посещено', hint: 'Название места, адрес или город', image: image('mountains') },
};
