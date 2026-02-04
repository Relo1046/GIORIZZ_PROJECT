const { Sequelize } = require('sequelize');

// Configurazione connessione
// Parametri: 'nome_db', 'utente', 'password', { opzioni }
const sequelize = new Sequelize('giorizz_db', 'postgres', 'giorizz2026', {
    host: 'localhost',
    dialect: 'postgres',
    logging: false, // Mettiamo false per non intasare il terminale di scritte tecniche
});

module.exports = sequelize;