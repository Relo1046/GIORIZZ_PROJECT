const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const Booking = sequelize.define('Booking', {
    pickup: { type: DataTypes.STRING, allowNull: false },
    dropoff: { type: DataTypes.STRING, allowNull: false },
    date: { type: DataTypes.STRING, allowNull: false },
    vehicleType: { type: DataTypes.STRING, allowNull: false },
    price: { type: DataTypes.FLOAT, allowNull: false },
    status: { type: DataTypes.STRING, defaultValue: 'PENDING' },
    
    // NUOVE COLONNE FONDAMENTALI
    email: { type: DataTypes.STRING, allowNull: true }, 
    passengerName: { type: DataTypes.STRING, allowNull: true },
    notes: { type: DataTypes.STRING, allowNull: true },
    flightNumber: { type: DataTypes.STRING, allowNull: true }
});

module.exports = Booking;