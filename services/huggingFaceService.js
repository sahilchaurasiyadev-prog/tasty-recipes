const { GoogleGenerativeAI } = require("@google/generative-ai");

// Initialize Gemini
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY); // Replace with your Gemini API key

const generateRecipe = async (ingredients, dietaryPreferences) => {
  const model = genAI.getGenerativeModel({ model: "gemini-3-flash-preview" });

  const prompt = `Create a detailed recipe using these ingredients: ${ingredients.join(', ')}.
Dietary preferences: ${dietaryPreferences.join(', ')}.
Provide the following details:
- Recipe Title
- Ingredients List
- Step-by-step Instructions
- Cooking Time
- Difficulty (Easy/Medium/Hard)
- Nutritional Information (Calories, Protein, Carbs, Fat)

Example:
Title: Low Fat Chicken Noodle Soup
Ingredients: 1 lb. chicken, cooked and shredded, 1 medium onion, diced, 4 cups chicken broth, 2 cups noodles
Instructions: 1. Sauté onions in a pot until translucent. 2. Add chicken broth and bring to a boil. 3. Add noodles and cook until tender. 4. Stir in shredded chicken and serve.
Cooking Time: 30 minutes
Difficulty: Easy
Nutritional Information: Calories: 250, Protein: 20g, Carbs: 30g, Fat: 5g

Now, generate a recipe using the provided ingredients and dietary preferences.`;

  try {
    console.log('Sending request to Gemini API...');
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const generatedText = response.text();

    console.log('Received response from Gemini API:', generatedText);
    return generatedText;
  } catch (error) {
    console.error('Error generating recipe with Gemini:', error);
    return null;
  }
};

module.exports = { generateRecipe };