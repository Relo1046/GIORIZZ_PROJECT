const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const Partner = sequelize.define('Partner', {
    // Dati Personali
    firstName: { type: DataTypes.STRING, allowNull: false },
    lastName:  { type: DataTypes.STRING, allowNull: false },
    email:     { type: DataTypes.STRING, allowNull: false, unique: true },
    phone:     { type: DataTypes.STRING, allowNull: false },
    country:   { type: DataTypes.STRING, allowNull: false },
    city:      { type: DataTypes.STRING, allowNull: false },
    referralSource: { type: DataTypes.STRING, allowNull: true },
    password:   { type: DataTypes.STRING, allowNull: true },
    status:     { type: DataTypes.STRING, defaultValue: 'APPLIED' },
    isVerified: { type: DataTypes.BOOLEAN, defaultValue: false },

    // STEP 1: COMPANY INFO
    companyName:     { type: DataTypes.STRING, allowNull: true },
    legalForm:       { type: DataTypes.STRING, allowNull: true },
    companyAddress:  { type: DataTypes.STRING, allowNull: true },
    companyCity:     { type: DataTypes.STRING, allowNull: true },
    companyZip:      { type: DataTypes.STRING, allowNull: true },
    companyCountry:  { type: DataTypes.STRING, allowNull: true },
    taxId:           { type: DataTypes.STRING, allowNull: true },
    businessRegNum:  { type: DataTypes.STRING, allowNull: true },
    vatNumber:       { type: DataTypes.STRING, allowNull: true },
    
    // STEP 2: FLEET INFO
    priorExperience:    { type: DataTypes.STRING, allowNull: true },
    chauffeurCount:     { type: DataTypes.STRING, allowNull: true },
    firstClassCount:    { type: DataTypes.INTEGER, defaultValue: 0 },
    businessClassCount: { type: DataTypes.INTEGER, defaultValue: 0 },
    businessVanCount:   { type: DataTypes.INTEGER, defaultValue: 0 },
    fleetDescription:   { type: DataTypes.TEXT, allowNull: true },

    // STEP 3: FIRST CHAUFFEUR
    chauffeurSameAsRep:   { type: DataTypes.BOOLEAN, defaultValue: false },
    chauffeurPhoneCode:   { type: DataTypes.STRING, allowNull: true },
    chauffeurPhoneNumber: { type: DataTypes.STRING, allowNull: true },
    chauffeurLicenseId:   { type: DataTypes.STRING, allowNull: true },

    // STEP 3B: FIRST VEHICLE
    vehicleYear:  { type: DataTypes.STRING, allowNull: true },
    vehicleModel: { type: DataTypes.STRING, allowNull: true },
    vehicleClass: { type: DataTypes.STRING, allowNull: true },
    vehicleColor: { type: DataTypes.STRING, allowNull: true },
    vehiclePlate: { type: DataTypes.STRING, allowNull: true },
    vehicleVIN:   { type: DataTypes.STRING, allowNull: true },

    // STEP 4: DOCUMENTS (Percorsi file)
    // Chauffeur Docs
    docDriverLicense: { type: DataTypes.STRING, allowNull: true },
    docKB:            { type: DataTypes.STRING, allowNull: true }, // Italia
    docRuolo:         { type: DataTypes.STRING, allowNull: true }, // Italia
    docProfilePic:    { type: DataTypes.STRING, allowNull: true },
    
    // Vehicle Docs
    docVehicleReg:       { type: DataTypes.STRING, allowNull: true }, // Libretto
    docNCCLicense:       { type: DataTypes.STRING, allowNull: true }, // Licenza NCC
    docInsurance:        { type: DataTypes.STRING, allowNull: true },
    docVehiclePhotos:    { type: DataTypes.STRING, allowNull: true },

    // Tracking Step
    onboardingStep:  { type: DataTypes.INTEGER, defaultValue: 1 }
});

module.exports = Partner;