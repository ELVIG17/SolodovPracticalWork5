import { test, expect, Page } from '@playwright/test';

const STATUSES = ['todo', 'in-progress', 'done'];

// ---------- хелперы ----------

async function openDialog(page: Page) {
  await page.getByTestId('add-card-btn').click();
  await expect(page.getByTestId('card-dialog')).toBeVisible();
}

async function saveCard(page: Page, title: string, description = '', priority = 'medium') {
  await openDialog(page);
  await page.getByTestId('card-title-input').fill(title);
  if (description) await page.getByTestId('card-description-input').fill(description);
  await page.getByTestId('card-priority-input').selectOption(priority);
  await page.getByTestId('save-btn').click();
  await expect(page.getByTestId('card-dialog')).not.toBeVisible();
}

// все карточки конкретной колонки
const cardsIn = (page: Page, status: string) =>
  page.getByTestId(`cards-${status}`).getByTestId('card');

const countBadge = (page: Page, status: string) =>
  page.getByTestId(`count-${status}`);

// ---------- тесты ----------

// Тест 1
test('Страница отображает три колонки', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Канбан-доска' })).toBeVisible();
  for (const s of STATUSES) {
    await expect(page.getByTestId(`column-${s}`)).toBeVisible();
  }
});

// Тест 2
test('Пустая доска: счётчики 0, пустые состояния видны', async ({ page }) => {
  await page.goto('/');
  for (const s of STATUSES) {
    await expect(page.getByTestId(`empty-${s}`)).toBeVisible();
    await expect(countBadge(page, s)).toHaveText('0');
  }
  await expect(page.getByTestId('card')).toHaveCount(0);
});

// Тест 3
test('Создание карточки с заголовком, описанием и приоритетом', async ({ page }) => {
  await page.goto('/');
  await saveCard(page, 'Написать тесты', 'E2E', 'high');

  const card = cardsIn(page, 'todo');
  await expect(card).toHaveCount(1);
  await expect(card.getByTestId('card-title')).toHaveText('Написать тесты');
  await expect(card.getByTestId('card-description')).toHaveText('E2E');
  await expect(card.getByTestId('card-priority')).toHaveText('Высокий');

  await expect(countBadge(page, 'todo')).toHaveText('1');
  await expect(countBadge(page, 'in-progress')).toHaveText('0');
  await expect(countBadge(page, 'done')).toHaveText('0');
});

// Тест 4
test('Валидация: пустой заголовок не создаёт карточку', async ({ page }) => {
  await page.goto('/');
  await openDialog(page);
  // пробел, а не пустота: иначе сработает нативный required, а не обработчик из app.js
  await page.getByTestId('card-title-input').fill(' ');
  await page.getByTestId('card-description-input').fill('только описание');
  await page.getByTestId('save-btn').click();

  await expect(page.getByTestId('card-error')).toBeVisible();
  await expect(page.getByTestId('card-error')).toHaveText('Заголовок обязателен');
  await expect(page.getByTestId('card')).toHaveCount(0);
  await expect(page.getByTestId('card-dialog')).toBeVisible(); // не закрылся
});

// Тест 5
test('Отмена не создаёт карточку', async ({ page }) => {
  await page.goto('/');
  await openDialog(page);
  await page.getByTestId('card-title-input').fill('Черновик');
  await page.getByTestId('cancel-btn').click();

  await expect(page.getByTestId('card-dialog')).not.toBeVisible();
  await expect(page.getByTestId('card')).toHaveCount(0);

  await openDialog(page); // форма сброшена
  await expect(page.getByTestId('card-title-input')).toHaveValue('');
});

// Тест 6
test('Редактирование карточки', async ({ page }) => {
  await page.goto('/');
  await saveCard(page, 'Старый заголовок', '', 'low');

  await page.getByTestId('edit-card').click();
  await expect(page.getByTestId('card-dialog')).toBeVisible();
  await expect(page.getByTestId('card-title-input')).toHaveValue('Старый заголовок');

  await page.getByTestId('card-title-input').fill('Новый заголовок');
  await page.getByTestId('card-priority-input').selectOption('high');
  await page.getByTestId('save-btn').click();

  await expect(page.getByTestId('card-title')).toHaveText('Новый заголовок');
  await expect(page.getByTestId('card-priority')).toHaveText('Высокий');
  await expect(page.getByTestId('card')).toHaveCount(1); // не создалась новая
});

// Тест 7
test('Удаление карточки', async ({ page }) => {
  await page.goto('/');
  await saveCard(page, 'Первая');
  await saveCard(page, 'Вторая');

  await cardsIn(page, 'todo').filter({ hasText: 'Первая' })
    .getByTestId('delete-card').click();

  await expect(cardsIn(page, 'todo')).toHaveCount(1);
  await expect(cardsIn(page, 'todo').getByTestId('card-title')).toHaveText('Вторая');
  await expect(countBadge(page, 'todo')).toHaveText('1');
});

// Тест 8
test('Кнопка "Очистить всё"', async ({ page }) => {
  await page.goto('/');
  await saveCard(page, 'Первая');
  await saveCard(page, 'Вторая');
  await cardsIn(page, 'todo').filter({ hasText: 'Вторая' })
    .getByTestId('move-next').click(); // вторая теперь в in-progress

  await page.getByTestId('clear-all').click();

  await expect(page.getByTestId('card')).toHaveCount(0);
  for (const s of STATUSES) {
    await expect(countBadge(page, s)).toHaveText('0');
    await expect(page.getByTestId(`empty-${s}`)).toBeVisible();
  }
});

// Тест 9
test('Кнопка "→" двигает карточку вперёд', async ({ page }) => {
  await page.goto('/');
  await saveCard(page, 'Задача');

  await cardsIn(page, 'todo').getByTestId('move-next').click();

  await expect(cardsIn(page, 'in-progress')).toHaveCount(1);
  await expect(cardsIn(page, 'todo')).toHaveCount(0);
  await expect(countBadge(page, 'todo')).toHaveText('0');
  await expect(countBadge(page, 'in-progress')).toHaveText('1');
  await expect(countBadge(page, 'done')).toHaveText('0');
});

// Тест 10
test('Кнопка "←" двигает карточку назад', async ({ page }) => {
  await page.goto('/');
  await saveCard(page, 'Задача');

  await cardsIn(page, 'todo').getByTestId('move-next').click();
  await cardsIn(page, 'in-progress').getByTestId('move-next').click(); // теперь в done

  await cardsIn(page, 'done').getByTestId('move-prev').click();

  await expect(cardsIn(page, 'in-progress')).toHaveCount(1);
  await expect(countBadge(page, 'in-progress')).toHaveText('1');
  await expect(countBadge(page, 'done')).toHaveText('0');
});

// Тест 11
test('На границах колонок кнопки перемещения скрыты', async ({ page }) => {
  await page.goto('/');
  await saveCard(page, 'Задача');

  // в todo: нет move-prev, есть move-next
  await expect(cardsIn(page, 'todo').getByTestId('move-prev')).toHaveCount(0);
  await expect(cardsIn(page, 'todo').getByTestId('move-next')).toBeVisible();

  // двигаем в done
  await cardsIn(page, 'todo').getByTestId('move-next').click();
  await cardsIn(page, 'in-progress').getByTestId('move-next').click();

  // в done: нет move-next, есть move-prev
  await expect(cardsIn(page, 'done').getByTestId('move-next')).toHaveCount(0);
  await expect(cardsIn(page, 'done').getByTestId('move-prev')).toBeVisible();
});

// Тест 12
test('Поиск по заголовку и описанию', async ({ page }) => {
  await page.goto('/');
  await saveCard(page, 'Купить хлеб', 'Продукты');
  await saveCard(page, 'Написать отчёт', 'Для работы');
  await saveCard(page, 'Позвонить маме');

  const search = page.getByTestId('search');
  const titles = page.getByTestId('card').getByTestId('card-title');

  await search.fill('хлеб');
  await expect(titles).toHaveCount(1);
  await expect(titles).toHaveText('Купить хлеб');

  await search.fill('');
  await search.fill('работы'); // по описанию!
  await expect(titles).toHaveCount(1);
  await expect(titles).toHaveText('Написать отчёт');

  await search.fill('');
  await expect(titles).toHaveCount(3);
});

// Тест 13
test('Фильтр по приоритету', async ({ page }) => {
  await page.goto('/');
  await saveCard(page, 'Срочное', '', 'high');
  await saveCard(page, 'Обычное', '', 'medium');
  await saveCard(page, 'Лёгкое', '', 'low');

  await page.getByTestId('filter-priority').selectOption('high');

  const card = cardsIn(page, 'todo');
  await expect(card).toHaveCount(1);
  await expect(card.getByTestId('card-priority')).toHaveText('Высокий');

  await page.getByTestId('filter-priority').selectOption('');
  await expect(page.getByTestId('card')).toHaveCount(3);
});
