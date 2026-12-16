//** Example file (DO NOT DELETE UNTIL WE ALL UNDERSTAND WHAT IT DOES)
// These are front end request functions 
// **NOT SQL queries**
//  Example of how menyApi.js could look like:
// 
// export async function getAllMenuItems() {
//     const response = await fetch('/api/menu-items');
//
//     if (!response.ok) {
//         throw new Error('Failed to retrieve menu items');
//     }
//
//     return response.json();
// }
// 
// 1. Reach calls getAllMenyItems() 
// 2. fetch() sends a GET request to Express
// 3. Express receives the request
// 4. The controller retrieves menu items from PostgreSQL
// 5. Express returns the results as JSON
// 6. Our API function returns that info to React*/