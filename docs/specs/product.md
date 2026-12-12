# Meal Planner with Pantry — Product Requirements

_Status: Approved · Last updated: 2026-12-13_

# Overview

A household plans its breakfasts, lunches and dinners for the week, then gets a shopping list that already subtracts what is in the pantry. Members add their recipes once, scale each recipe to the number of people eating, and see exactly what to buy.

The app has three parts: a web front end with screens for recipes, pantry, the weekly plan and the shopping list; a back end that holds the rules (scaling, unit conversion, the shopping list); and one SQLite database file that stores every household's data.

# Goals

- A user can add a recipe, plan a week of meals, and get a shopping list in a few steps.
- Shopping quantities are always correct: a recipe scaled to 6 servings always needs exactly 1.5 times the amount for 4 servings.
- No user can see or change another household's recipes, pantry or plans.
- The app works on a phone (375px wide) and on a desktop (1280px wide).

# Roles

|Role|Description|Can do|
|---|---|---|
|Household member|Anyone who logs in to a household's shared account|See and change that household's recipes, pantry, meal plan and shopping list|

Ownership rule: One account belongs to one household. Every recipe, pantry item, meal plan entry and shopping list belongs to the household that created it. A user can only see and change data of their own household. Being logged in is not enough; every action also checks that the data belongs to the signed-in household.

# Assumptions

- One household has one shared login. There is no record of which person made a change.
- Dry goods measured by volume are approximate. One cup is always 240 ml and one tablespoon is always 15 ml, for every ingredient, so a shopping list for flour or sugar measured in cups is an estimate. Recipes that need an exact amount can be written in grams.
- The pantry changes only when a person edits it by hand. Making a shopping list never changes the pantry.
- Each day has three meal slots: breakfast, lunch and dinner.
- Households do not share recipes or pantries with each other.
- No nutrition information, no costs and no recipe import from websites.
- The shopping list shows amounts only. It does not check prices or stores.

# Key terms

|Term|Meaning|
|---|---|
|Household|The group that shares one login and owns all the data in the app|
|Recipe|A named dish with base servings and a list of ingredients, each with an amount and a unit|
|Base servings|The number of servings a recipe's ingredient amounts are written for|
|Requested servings|The number of servings a meal in the plan is cooked for|
|Pantry item|An ingredient the household has in stock, with an amount and a unit|
|Meal slot|One of breakfast, lunch or dinner on one day of the week|
|Meal plan|The recipes assigned to every meal slot of one week, each with its requested servings|
|Shopping list|The amounts still to buy for the meal plan, after the pantry is subtracted|
|Weight unit|Gram (g) or kilogram (kg); kilograms convert to grams (1 kg = 1000 g)|
|Liquid unit|Millilitre (ml), litre (l), cup (240 ml), tablespoon (15 ml) or teaspoon (5 ml)|
|Count unit|A unit that counts things, such as "egg", "clove" or "slice"; never converted|
|Same ingredient|Two ingredient names that match after ignoring letter case and extra spaces at the start and end|

# MVP scope

Each feature gets its own spec in `docs/specs/features/` and its own plan in `docs/plans/`. The table order is the build order: `/feature-loop` without an argument takes the first feature that is not built yet.

|#|Feature|What it includes|Depends on|Done when|
|---|---|---|---|---|
|F1|Accounts and household|Register a household account, log in and log out. Every page after login shows only that household's data.|none|A new user can register and log in, and a second household's login cannot see the first household's data|
|F2|Recipe library|Add, edit and delete recipes: name, base servings, and ingredients with amount and unit|F1|A recipe saves with its base servings and ingredients, shows in the list, and another household cannot open it|
|F3|Pantry|Add, edit and delete pantry items: ingredient, amount and unit|F1|A pantry item saves with its amount and unit, and another household cannot see it|
|F4|Weekly meal plan|Assign a recipe to each breakfast, lunch and dinner slot of a week, with requested servings (default: the recipe's base servings)|F2|A week of meals saves, and each meal shows its ingredients scaled to its requested servings (R1)|
|F5|Shopping list|Build the shopping list for the week's plan, minus pantry stock|F3, F4|The shopping list matches every worked example in the business rules, and editing the plan or the pantry updates it|

# Business rules

|#|Rule|
|---|---|
|R1|**Scaling.** Amount needed = base amount × requested servings ÷ base servings.|
|R2|**Shopping list.** For each ingredient, amount to buy = total needed across the week − pantry stock, never below zero. Needed amounts are added up across all meals of the week before the pantry is subtracted.|
|R3|**Units.** Before subtracting, convert weights to grams (1 kg = 1000 g) and liquids to millilitres (1 l = 1000 ml, 1 cup = 240 ml, 1 tablespoon = 15 ml, 1 teaspoon = 5 ml). Count units convert to nothing and match only the same count unit.|
|R4|**Same ingredient.** Ingredients match by name after ignoring letter case and spaces at the start and end of the name. "Flour" and " flour " are one ingredient.|
|R5|**The pantry is changed only by hand.** Making or viewing the shopping list never adds, removes or changes a pantry item.|

## Worked examples

Example 1: Scaling. A recipe with 200 g flour for 4 servings, scaled to 6 requested servings, needs 300 g flour (200 × 6 ÷ 4).

Example 2: Shopping list, enough in stock. The week's plan needs 300 g flour and the pantry holds 400 g flour. The shopping list shows nothing to buy for flour.

Example 3: Shopping list, partly in stock. The week's plan needs 300 g flour and the pantry holds 150 g flour. The shopping list shows 150 g flour to buy.

Example 4: Adding across meals. Monday's pancakes need 100 g flour and Thursday's bread needs 50 g " flour " (with a space before it). The week needs 150 g flour (R2 and R4), and with 0 g in the pantry, the list shows 150 g to buy.

Example 5: Count units are not converted. A recipe needs 2 cloves garlic. The pantry holds 10 g garlic. The garlic is a count unit against a weight, so nothing is subtracted (R3). The shopping list shows 2 cloves garlic to buy.

Example 6: Eggs. A recipe with 2 eggs for 4 servings, scaled to 6 servings, needs 3 eggs (2 × 6 ÷ 4). With 1 egg in the pantry, the shopping list shows 2 eggs to buy.

Example 7: Liquids in mixed units. A recipe needs 1 cup milk (240 ml). The pantry holds 300 ml milk. The milk needed is 240 ml and the pantry has 300 ml, so the shopping list shows nothing to buy for milk. With 200 ml in the pantry, it shows 40 ml to buy.

Example 8: Pantry is not changed. The shopping list shows 150 g flour to buy and the pantry holds 150 g flour. Viewing the list leaves the pantry at 150 g flour (R5).

# After the core

|Feature|When|
|---|---|
|Separate logins for each household member, with a record of who changed what|Only if time or budget remains|
|Pantry deduction when a meal is marked cooked|Only if time or budget remains|
|Shopping list grouped by shop aisle|Only if time or budget remains|
|Recipes exact in cups for dry goods (stored with a density per ingredient)|Only if time or budget remains|
|Pantry items with expiry dates|Only if time or budget remains|
|Sharing recipes between households|Out of scope|
|Nutrition information, costs and prices|Out of scope|
|Recipe import from websites|Out of scope|
