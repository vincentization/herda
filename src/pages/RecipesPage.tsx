// Extras → Rezepte: group recipe collection (list, detail, create / edit).
import { Navigate, Route, Routes } from 'react-router'
import RecipeDetailScreen from './recipes/RecipeDetail'
import RecipeFormScreen from './recipes/RecipeForm'
import RecipeListScreen from './recipes/RecipeList'

export default function RecipesPage() {
  return (
    <Routes>
      <Route index element={<RecipeListScreen />} />
      <Route path="neu" element={<RecipeFormScreen />} />
      <Route path=":recipeId" element={<RecipeDetailScreen />} />
      <Route path=":recipeId/bearbeiten" element={<RecipeFormScreen />} />
      <Route path="*" element={<Navigate to="/extras/rezepte" replace />} />
    </Routes>
  )
}
