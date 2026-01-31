const express = require('express');
const { generateRecipe } = require('../services/huggingFaceService');
const Recipe = require('../models/Recipe');
const User = require('../models/User');
const auth = require('../middleware/auth');
const router = express.Router();

const parseGeneratedRecipe = (generatedText) => {
  // Split into lines and clean them
  const lines = generatedText.split('\n').map(line => line.trim()).filter(Boolean);

  let title = '';
  let ingredients = [];
  let instructions = [];
  let nutritionalInfo = '';
  let cookingTime = '';
  let difficulty = '';

  // Helper function to clean list items
  const cleanListItem = (text) => {
    return text
      .replace(/^\s*[•*-]\s*/, '') // Remove bullet points
      .replace(/^\s*\d+\.\s*/, '') // Remove numbered lists
      .replace(/\*\*/g, '') // Remove markdown bold
      .trim();
  };

  let currentSection = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lowerLine = line.toLowerCase();

    // Check for various title formats
    if (line.startsWith('##') || line.startsWith('#')) {
      title = line.replace(/^#+\s*/, '').trim();
      continue;
    } 
    // Check for various section headers
    else if (lowerLine.includes('recipe title:')) {
      title = line.replace(/recipe title:/i, '').trim();
      continue;
    } else if (lowerLine.match(/\*\*ingredients:?\*\*/) || lowerLine.includes('ingredients list:')) {
      currentSection = 'ingredients';
      continue;
    } else if (lowerLine.match(/\*\*instructions:?\*\*/) || lowerLine.includes('step-by-step instructions:')) {
      currentSection = 'instructions';
      continue;
    } else if (lowerLine.match(/\*\*cooking time:?\*\*/) || lowerLine.includes('cooking time:')) {
      const timeValue = line.replace(/\*\*cooking time:?\*\*/i, '')
                            .replace(/cooking time:/i, '')
                            .trim();
      cookingTime = timeValue;
      continue;
    } else if (lowerLine.match(/\*\*difficulty:?\*\*/) || lowerLine.includes('difficulty:')) {
      const diffValue = line.replace(/\*\*difficulty:?\*\*/i, '')
                            .replace(/difficulty:/i, '')
                            .trim();
      difficulty = diffValue;
      continue;
    } else if (lowerLine.includes('nutritional information') || lowerLine.match(/\*\*nutritional information:?\*\*/)) {
      currentSection = 'nutritional';
      continue;
    }

    // Process content based on current section
    if (currentSection === 'ingredients') {
      if (line.startsWith('*') || line.startsWith('-') || line.startsWith('•')) {
        const ingredient = cleanListItem(line);
        ingredients.push(ingredient);
      }
    } else if (currentSection === 'instructions') {
      // Match numbered lists with or without markdown formatting
      if (/^\d+\./.test(line) || /^\*\*\d+\./.test(line) || line.match(/^\*\*[A-Za-z]+.*:\*\*/)) {
        const instruction = cleanListItem(line);
        instructions.push(instruction);
      }
    } else if (currentSection === 'nutritional') {
      if (!lowerLine.includes('note:')) {
        if (line.startsWith('*') || line.startsWith('-') || /^\*\*\w+:\*\*/.test(line)) {
          const nutri = cleanListItem(line);
          nutritionalInfo += (nutritionalInfo ? ', ' : '') + nutri;
        }
      }
    }
  }

  // If ingredients array is empty, check if there's a "No ingredients listed" message
  if (ingredients.length === 0) {
    ingredients = ['No ingredients available'];
  }

  // Default values for empty sections
  title = title || 'Untitled Recipe';
  instructions = instructions.length ? instructions : ['No instructions available'];
  nutritionalInfo = nutritionalInfo || 'Nutritional information not available';
  cookingTime = cookingTime || 'Not specified';
  difficulty = difficulty || 'Not specified';

  // Clean up any remaining markdown formatting
  title = title.replace(/\*\*/g, '');
  cookingTime = cookingTime.replace(/\*\*/g, '');
  difficulty = difficulty.replace(/\*\*/g, '');

  return {
    title,
    ingredients,
    instructions,
    nutritionalInfo,
    cookingTime,
    difficulty,
  };
};

// router.post('/generate-recipe', async (req, res) => {
//   const { ingredients, dietaryPreferences } = req.body;

//   try {
//     console.log('Generating recipe for ingredients:', ingredients);
//     console.log('Dietary preferences:', dietaryPreferences);

//     const generatedRecipeText = await generateRecipe(ingredients, dietaryPreferences);

//     if (!generatedRecipeText) {
//       console.error('No recipe text generated');
//       return res.status(500).json({ message: 'Failed to generate recipe' });
//     }

//     console.log('Raw generated recipe text:', generatedRecipeText);

//     const recipe = parseGeneratedRecipe(generatedRecipeText);
    
//     console.log('Parsed recipe:', recipe);

//     res.status(201).json(recipe);
//   } catch (error) {
//     console.error('Error generating recipe:', error);
//     res.status(500).json({ message: 'Error generating recipe', error: error.message });
//   }
// });

//new
router.post('/generate-recipe', async (req, res) => {
  const { ingredients, dietaryPreferences } = req.body;

  try {
    const generatedRecipeText = await generateRecipe(ingredients, dietaryPreferences);
    
    if (!generatedRecipeText) {
      return res.status(500).json({ message: 'Failed to generate recipe' });
    }

    const parsedRecipe = parseGeneratedRecipe(generatedRecipeText);
    
    // Save the recipe to database to get an ID
    const newRecipe = new Recipe(parsedRecipe);
    const savedRecipe = await newRecipe.save();
    
    res.status(201).json(savedRecipe); // This will include the _id
    
  } catch (error) {
    console.error('Error generating recipe:', error);
    res.status(500).json({ message: 'Error generating recipe', error: error.message });
  }
});

// Add this after your existing routes
router.post('/save-recipe', async (req, res) => {
  const { title, ingredients, instructions, cookingTime, difficulty, nutritionalInfo } = req.body;

  try {
    // Check if the recipe already exists (based on title)
    const existingRecipe = await Recipe.findOne({ title });
    
    if (existingRecipe) {
      return res.status(200).json({ 
        message: 'Recipe already exists in your collection!',
        recipe: existingRecipe
      });
    }

    // Create and save the new recipe
    const newRecipe = new Recipe({
      title,
      ingredients,
      instructions,
      cookingTime,
      difficulty,
      nutritionalInfo,
    });

    const savedRecipe = await newRecipe.save();
    res.status(201).json({ 
      message: 'Recipe saved successfully!',
      recipe: savedRecipe
    });
  } catch (error) {
    console.error('Error saving recipe:', error);
    res.status(500).json({ message: 'Error saving recipe', error: error.message });
  }
});

// Get all saved recipes
router.get('/saved-recipes', async (req, res) => {
  try {
    const recipes = await Recipe.find({}).sort({ createdAt: -1 });
    res.status(200).json(recipes);
  } catch (error) {
    console.error('Error fetching saved recipes:', error);
    res.status(500).json({ message: 'Failed to fetch saved recipes', error: error.message });
  }
});

// Get a single recipe by ID
// In recipeRoutes.js - Update the get recipe by ID endpoint
// Ensure this route exists and is working
router.get('/:id', async (req, res) => {
  try {
    // Check if it's a predefined recipe ID first
    if (req.params.id === '1') {
      const predefined = {
        _id: '1',
        title: 'Classic Margherita Pizza',
        ingredients: ['Pizza dough', 'Tomato sauce', 'Fresh mozzarella', 'Basil leaves'],
        instructions: [
          'Preheat oven to 475°F (245°C)',
          'Roll out the pizza dough',
          'Spread tomato sauce and add toppings',
          'Bake for 10-12 minutes'
        ],
        cookingTime: '30 mins',
        difficulty: 'Medium',
        nutritionalInfo: 'Calories: 285 per slice'
      };
      return res.json(predefined);
    }

    // Check MongoDB for other recipes
    if (!req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ message: 'Invalid recipe ID format' });
    }

    const recipe = await Recipe.findById(req.params.id);
    if (!recipe) {
      return res.status(404).json({ message: 'Recipe not found' });
    }
    res.json(recipe);
  } catch (error) {
    console.error('Error fetching recipe:', error);
    res.status(500).json({ 
      message: 'Failed to fetch recipe', 
      error: error.message 
    });
  }
});

// Delete a recipe
router.delete('/:id', async (req, res) => {
  try {
    const recipe = await Recipe.findByIdAndDelete(req.params.id);
    if (!recipe) {
      return res.status(404).json({ message: 'Recipe not found' });
    }
    res.status(200).json({ message: 'Recipe deleted successfully' });
  } catch (error) {
    console.error('Error deleting recipe:', error);
    res.status(500).json({ message: 'Failed to delete recipe', error: error.message });
  }
});

// Add this to your existing routes
router.get('/predefined/:id', async (req, res) => {
  try {
    const predefinedRecipes = [
      {
        _id: '1',
        title: 'Classic Margherita Pizza',
        ingredients: ['Pizza dough', 'Tomato sauce', 'Fresh mozzarella', 'Basil leaves'],
        instructions: [
          'Preheat oven to 475°F (245°C)',
          'Roll out the pizza dough',
          'Spread tomato sauce and add toppings',
          'Bake for 10-12 minutes'
        ],
        cookingTime: '30 mins',
        difficulty: 'Medium',
        nutritionalInfo: 'Calories: 285 per slice'
      },
      // Add other predefined recipes here...
    ];

    const recipe = predefinedRecipes.find(r => r._id === req.params.id);
    
    if (!recipe) {
      return res.status(404).json({ message: 'Recipe not found' });
    }

    res.status(200).json(recipe);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching recipe' });
  }
});

module.exports = router;