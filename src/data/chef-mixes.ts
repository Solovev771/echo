export type ChefPart = {
  tech: string;
  guest: string;
  percent: number;
};

export type ChefMix = {
  id: string;
  element: string;
  name: string;
  keys: string;
  story: string;
  recipe: ChefPart[];
};

/** Author's element line from the ChefsMix guide. */
export const chefMixes: ChefMix[] = [
  {
    id: "phoenix",
    element: "Огонь",
    name: "Phoenix",
    keys: "Возрождение · Пробуждение · Искра",
    story:
      "Вход в Ауру. Не разгоняемся — собираем поле. Мякоть Пейота держит, цитрус режет лишний шум, Ягодный Цветок тянет к своим. Не торопись.",
    recipe: [
      { tech: "Кактус", guest: "Мякоть Пейота", percent: 40 },
      { tech: "Лемонграсс", guest: "Цитрусовая свежесть", percent: 30 },
      { tech: "Бузина", guest: "Ягодный Цветок", percent: 20 },
      { tech: "Алоэ", guest: "Травянистый экстракт", percent: 10 },
    ],
  },
  {
    id: "abyss",
    element: "Вода",
    name: "Abyss",
    keys: "Глубина · Поток · Течение",
    story:
      "Не кофе. Просто ток: Энергия, Лаймовая вода, Мякоть Пейота, Зелёное яблоко. Сел — и поехал. Без истерики.",
    recipe: [
      { tech: "Гоал", guest: "Энергия", percent: 35 },
      { tech: "Лаймовый сорбет", guest: "Лаймовая вода", percent: 25 },
      { tech: "Кактус", guest: "Мякоть Пейота", percent: 20 },
      { tech: "Айс гренни", guest: "Зелёное яблоко", percent: 20 },
    ],
  },
  {
    id: "gaia",
    element: "Земля",
    name: "Gaia",
    keys: "Изобилие · Жизнь · Тепло",
    story:
      "Когда хочется сесть дальше от шума. Мадху густой, гуава греет, Дюшес мягкий, Сливочный орех закрывает мир снаружи. Не одиночество — своя комната на чашу.",
    recipe: [
      { tech: "Мёд", guest: "Мадху", percent: 35 },
      { tech: "Кашмир гуава", guest: "Пряная Гуава", percent: 30 },
      { tech: "Груша", guest: "Дюшес", percent: 20 },
      { tech: "Кокос", guest: "Сливочный орех", percent: 15 },
    ],
  },
  {
    id: "aether",
    element: "Воздух",
    name: "Aether",
    keys: "Свобода · Лёгкость · Дыхание",
    story:
      "Когда в жизни тесно — вот этот микс. Помело с горчинкой, Сад Гесперид, Тропический сок, цитрус. Не разгоняет — раздвигает.",
    recipe: [
      { tech: "Памела", guest: "Помело", percent: 35 },
      { tech: "Оранжина", guest: "Сад Гесперид", percent: 30 },
      { tech: "Ананас", guest: "Тропический сок", percent: 20 },
      { tech: "Лемонграсс", guest: "Цитрусовая свежесть", percent: 15 },
    ],
  },
];
