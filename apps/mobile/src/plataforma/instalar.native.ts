// Pone un localStorage (guardado en SQLite) en la app nativa, antes de que
// arranquen los stores que lo usan. Así la sesión, el tutorial visto y el
// lienzo de Práctica no se pierden al cerrar la app.
import "expo-sqlite/localStorage/install";
