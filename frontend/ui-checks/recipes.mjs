/** The recipes every check file starts with. */
const recipe = (nr, name, effort, time_minutes, kids_favorite, tags) => ({
  nr, name, effort, time_minutes, kids_favorite, tags, servings: 4, ingredients: 'water\nsalt', steps: 'Mix\nCook',
})

export const recipes = [
  recipe(1, 'Käsespätzle', 2, 45, 9, ['main', 'pasta', 'vegetarian']),
  recipe(2, 'Linsen Suppe', 1, 60, 5, ['main', 'soup', 'vegan']),
  recipe(3, 'Tomatensuppe', 1, 30, 8, ['soup', 'vegan', 'quick']),
  recipe(4, 'Lasagne', 3, 120, 10, ['main', 'pasta', 'family']),
  recipe(5, 'Maße Brot', 2, 90, null, ['baking']),
  recipe(6, 'Pfannkuchen', 1, 20, 10, ['sweet', 'quick', 'family']),
  recipe(7, 'Curry', 2, 40, 2, ['main', 'spicy', 'vegan']),
]
