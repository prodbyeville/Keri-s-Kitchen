// Course -> categories. Edit freely; recipes store plain strings.
export const COURSES: Record<string, string[]> = {
  Breakfast: ["Eggs", "Pancakes & Waffles", "Baked Goods", "Oats & Grains", "Smoothies", "Brunch"],
  Lunch: ["Sandwiches", "Salads", "Soups", "Wraps & Bowls"],
  Dinner: ["Chicken", "Beef", "Pork", "Seafood", "Pasta", "Vegetarian", "Casseroles", "Soups & Stews", "Slow Cooker", "Pizza"],
  Appetizer: ["Dips", "Finger Foods", "Boards"],
  Side: ["Vegetables", "Potatoes", "Rice & Grains", "Breads & Rolls", "Salads"],
  Snack: ["Sweet", "Savory", "Kid Friendly"],
  Dessert: ["Cakes", "Cupcakes", "Cookies", "Brownies & Bars", "Pies & Tarts", "Frozen", "Candy", "Puddings", "Muffins & Quick Breads"],
  Drink: ["Cocktails", "Coffee & Tea", "Smoothies", "Punch"],
  Other: [],
};

export const COURSE_NAMES = Object.keys(COURSES);

// Suggested tags, grouped. Any tag can still be typed freely.
export const TAG_GROUPS: Record<string, string[]> = {
  Cuisine: ["American", "Italian", "Mexican", "Asian", "Mediterranean", "Southern", "French", "Indian"],
  Diet: ["Vegetarian", "Vegan", "Gluten Free", "Dairy Free", "Low Carb", "High Protein", "Nut Free"],
  Method: ["Oven", "Stovetop", "Slow Cooker", "Instant Pot", "Air Fryer", "Grill", "No Bake", "One Pan", "Make Ahead", "Freezer Friendly"],
  Occasion: ["Weeknight", "Holiday", "Christmas", "Thanksgiving", "Easter", "Party", "Potluck", "Date Night", "Meal Prep"],
  Flavor: ["Chocolate", "Lemon", "Cheesy", "Spicy", "Comfort Food", "Fresh", "Cinnamon"],
};

export const ALL_SUGGESTED = Object.values(TAG_GROUPS).flat();
