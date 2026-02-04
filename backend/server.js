const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const nodemailer = require('nodemailer');
const sequelize = require('./database');
const Booking = require('./models/Booking');
const Partner = require('./models/Partner');
const multer = require('multer');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(bodyParser.json());

// CONFIGURAZIONE EMAIL
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: 'giorizz.dev@gmail.com', 
        pass: 'rmuu bpei iqyw mchp' 
    }
});

const PREZZI = {
    business: { base: 40, al_km: 2.00 },
    van:      { base: 50, al_km: 2.50 },
    first:    { base: 80, al_km: 4.00 }
};

// CONFIGURAZIONE UPLOAD FILE
// 1. Crea la cartella 'uploads' se non esiste
const uploadDir = './uploads';
if (!fs.existsSync(uploadDir)){
    fs.mkdirSync(uploadDir);
}
// Funzione per pulire il nome della cartella (via caratteri strani)
const sanitizeFolderName = (email) => {
    return email.replace(/[^a-zA-Z0-9]/g, '_');
};

// 2. Decidi dove e come salvare i file
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        // Recuperiamo l'email dal body. 
        // IMPORTANTE: Nel frontend dobbiamo appendere l'email PRIMA dei file nel FormData.
        let userFolder = 'unknown_user';
        if (req.body.email) {
            userFolder = sanitizeFolderName(req.body.email);
        }

        // Determiniamo se è doc Chauffeur o Veicolo in base al nome del campo
        let subFolder = 'MISC';
        if (file.fieldname.startsWith('docDriver') || file.fieldname.startsWith('docKB') || file.fieldname.startsWith('docRuolo') || file.fieldname.startsWith('docProfile')) {
            subFolder = 'CHAUFFEUR';
        } else if (file.fieldname.startsWith('docVehicle') || file.fieldname.startsWith('docNCC') || file.fieldname.startsWith('docInsur')) {
            subFolder = 'VEHICLE';
        }

        // Percorso completo: uploads/email_pulita/CHAUFFEUR/
        const finalPath = path.join('uploads', userFolder, subFolder);

        // Crea la cartella se non esiste (ricorsivo)
        if (!fs.existsSync(finalPath)){
            fs.mkdirSync(finalPath, { recursive: true });
        }

        cb(null, finalPath);
    },
    filename: function (req, file, cb) {
        // Nome file pulito: timestamp-nomeoriginale
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ storage: storage });

// 1. ROTTA: CALCOLO PREZZI
app.post('/api/calcola-prezzo', (req, res) => {
    const { pickup, dropoff } = req.body;
    const kmReali = Math.floor(Math.random() * (150 - 20) + 20);
    const costoBusiness = (PREZZI.business.base + (kmReali * PREZZI.business.al_km)).toFixed(2);
    const costoVan = (PREZZI.van.base + (kmReali * PREZZI.van.al_km)).toFixed(2);
    const costoFirst = (PREZZI.first.base + (kmReali * PREZZI.first.al_km)).toFixed(2);

    res.json({
        success: true,
        km: kmReali,
        prezzi: { business: costoBusiness, van: costoVan, first: costoFirst }
    });
});

// 2. ROTTA: SALVA PRENOTAZIONE + INVIA EMAIL
app.post('/api/prenotazioni', async (req, res) => {
    try {
        const { pickup, dropoff, date, vehicleType, price, email, passengerName, notes, flightNumber } = req.body;

        console.log("📝 Nuova prenotazione ricevuta per:", email);

        // Salvataggio DB
        const nuovaPrenotazione = await Booking.create({
            pickup, dropoff, date, vehicleType, price, email, passengerName, notes, flightNumber
        });

        // Invio Email
        const mailOptions = {
            from: '"GIORIZZ Concierge" <no-reply@giorizz.com>',
            to: email,
            subject: `Conferma Prenotazione #${nuovaPrenotazione.id} - GIORIZZ Global`,
            html: `
                <h1>Grazie ${passengerName || 'Cliente'}</h1>
                <p>La tua corsa da <strong>${pickup}</strong> a <strong>${dropoff}</strong> è confermata.</p>
                <p>Prezzo: € ${price}</p>
                <p>ID Prenotazione: #${nuovaPrenotazione.id}</p>
            `
        };

        // Tentativo invio email (non blocca se fallisce)
        try {
            await transporter.sendMail(mailOptions);
            console.log("📧 Email inviata correttamente.");
        } catch (e) {
            console.error("⚠️ Errore invio email (ma prenotazione salvata):", e.message);
        }

        res.json({ success: true, message: "Prenotazione salvata", booking_id: nuovaPrenotazione.id });

    } catch (error) {
        console.error("❌ Errore salvataggio:", error);
        res.status(500).json({ success: false, message: "Errore server" });
    }
});

// 3. ROTTA: LEGGI TUTTE LE PRENOTAZIONI (Per Admin)
app.get('/api/prenotazioni', async (req, res) => {
    try {
        const lista = await Booking.findAll({ order: [['createdAt', 'DESC']] });
        res.json(lista);
    } catch (error) { res.status(500).json({ error: "Errore server" }); }
});

// 4. ROTTA: AGGIORNA STATUS (Per Admin)
app.put('/api/prenotazioni/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;
        const p = await Booking.findByPk(id);
        if (!p) return res.status(404).json({ message: "Non trovata" });
        p.status = status;
        await p.save();
        res.json({ success: true });
    } catch (error) { res.status(500).json({ error: "Errore server" }); }
});

// 5. ROTTA: STORICO PRENOTAZIONI CLIENTE (QUELLA CHE TI MANCAVA/NON FUNZIONAVA)
app.get('/api/prenotazioni-cliente', async (req, res) => {
    try {
        const { email } = req.query; // Legge ?email=...
        console.log("🔍 Dashboard chiede storico per:", email);

        if (!email) return res.status(400).json({ success: false, message: "Email mancante" });

        const prenotazioni = await Booking.findAll({
            where: { email: email },
            order: [['createdAt', 'DESC']]
        });
        
        console.log(`✅ Trovate ${prenotazioni.length} prenotazioni per ${email}`);
        res.json({ success: true, data: prenotazioni });

    } catch (error) {
        console.error("❌ Errore recupero storico:", error);
        res.status(500).json({ success: false, error: "Errore server" });
    }
});

// --- GESTIONE PARTNER ---

// 6. ROTTA: REGISTRAZIONE PARTNER (STEP 3)
app.post('/api/partner-signup', async (req, res) => {
    try {
        const { firstName, lastName, email, phone, country, city, referralSource } = req.body;

        console.log("👔 Nuova candidatura Partner:", email);

        // 1. Controlla se esiste già
        const esiste = await Partner.findOne({ where: { email: email } });
        if (esiste) {
            return res.status(400).json({ success: false, message: "Email already registered. Please login." });
        }

        // 2. Crea il Partner nel DB (Senza password per ora)
        const nuovoPartner = await Partner.create({
            firstName, lastName, email, phone, country, city, referralSource
        });

        // 3. Invia Email di Benvenuto (HTML Formattato)
        // Usiamo encodeURIComponent per proteggere caratteri come il '+'
        const confirmLink = `http://localhost:3000/partner-setup-password.html?email=${encodeURIComponent(email)}`; 

        const mailOptions = {
            from: '"GIORIZZ Partner Team" <partners@giorizz.com>',
            to: email,
            subject: `Welcome to GIORIZZ ${city} - Next Steps`,
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #eee;">
                    <div style="background-color: #191919; padding: 30px; text-align: center;">
                        <h1 style="color: #ffffff; letter-spacing: 5px; margin: 0;">GIORIZZ</h1>
                        <p style="color: #ff6b00; font-size: 12px; text-transform: uppercase;">Partner Network</p>
                    </div>
                    <div style="padding: 30px; color: #333;">
                        <h2>Thank you for your interest in working with GIORIZZ ${city}.</h2>
                        <p>Our Onboarding Portal will guide you through the application process.</p>
                        
                        <h3 style="margin-top: 30px;">Here's what will come next:</h3>
                        
                        <div style="margin-bottom: 20px;">
                            <p><strong>Step 1</strong><br>Create an account. You’ll be asked to set a password and provide a bit more information about yourself and your company.</p>
                            <p><strong>Step 2</strong><br>Upload all required documents proving legal compliance in ${city}. GIORIZZ only works with fully licensed partners.</p>
                            <p><strong>Step 3</strong><br>A dedicated team will verify your identity.</p>
                            <p><strong>Step 4</strong><br>Complete the chauffeur training.</p>
                            <p><strong>Step 5</strong><br>Sign your contract and add bank details.</p>
                            <p><strong>Step 6</strong><br>Participate in a live webinar.</p>
                            <p><strong>Step 7</strong><br>Accept your first GIORIZZ ride.</p>
                        </div>

                        <div style="text-align: center; margin: 40px 0;">
                            <a href="${confirmLink}" style="background-color: #ff6b00; color: white; padding: 15px 30px; text-decoration: none; font-weight: bold; border-radius: 5px; display: inline-block;">COMPLETE YOUR ACCOUNT</a>
                        </div>

                        <div style="background-color: #f9f9f9; padding: 15px; font-size: 12px; color: #666; border-left: 4px solid #191919;">
                            <p><strong>Please note:</strong> Please complete the steps above in the next 14 days to get your account up and running.</p>
                            <p>If you have any questions, please let us know at info@giorizz.com.</p>
                        </div>

                        <p style="margin-top: 30px;">Best regards,<br><strong>GIORIZZ Chauffeurs Partners Assistance</strong></p>
                    </div>
                </div>
            `
        };

        await transporter.sendMail(mailOptions);

        res.json({ success: true, message: "Partner created" });

    } catch (error) {
        console.error("Errore partner signup:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
});

// 7. ROTTA: IMPOSTA PASSWORD PARTNER (STEP 4)
app.post('/api/partner-set-password', async (req, res) => {
    try {
        const { email, password } = req.body;

        console.log("🔐 Impostazione password per:", email);

        // 1. Cerca il partner
        const partner = await Partner.findOne({ where: { email: email } });

        if (!partner) {
            return res.status(404).json({ success: false, message: "Partner not found" });
        }

        // 2. Aggiorna i dati
        partner.password = password; // In un'app reale qui la cifreremmo (hash)
        partner.status = 'ONBOARDING'; // Passa allo step successivo
        partner.isVerified = true;     // Email verificata
        
        await partner.save();

        console.log("✅ Password salvata e account verificato.");
        res.json({ success: true, message: "Account activated" });

    } catch (error) {
        console.error("Errore password:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
});

// 8. ROTTA: LOGIN PARTNER
app.post('/api/partner-login', async (req, res) => {
    try {
        const { email, password } = req.body;

        console.log("🔑 Tentativo login partner:", email);

        // 1. Cerca il partner
        const partner = await Partner.findOne({ where: { email: email } });

        if (!partner) {
            return res.status(401).json({ success: false, message: "Invalid email or password" });
        }

        // 2. Controlla la password
        // (Nota: In produzione useremmo bcrypt per criptare, qui confrontiamo stringhe per semplicità)
        if (partner.password !== password) {
            return res.status(401).json({ success: false, message: "Invalid email or password" });
        }

        // 3. Login riuscito
        console.log("✅ Partner loggato:", partner.firstName);
        
        res.json({
            success: true,
            name: partner.firstName,
            status: partner.status, // Serve per sapere se deve ancora caricare i documenti
            email: partner.email
        });

    } catch (error) {
        console.error("Errore login partner:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
});

// 9. ROTTA: ONBOARDING STEP 1 (COMPANY INFO)
app.post('/api/partner-onboarding-step1', async (req, res) => {
    try {
        const { email, companyName, legalForm, address, city, zip, country, taxId, regNum, vatId } = req.body;

        console.log("🏢 Salvataggio dati azienda per:", email);

        const partner = await Partner.findOne({ where: { email: email } });
        if (!partner) return res.status(404).json({ success: false, message: "Partner not found" });

        // Aggiorna dati
        partner.companyName = companyName;
        partner.legalForm = legalForm;
        partner.companyAddress = address;
        partner.companyCity = city;
        partner.companyZip = zip;
        partner.companyCountry = country;
        partner.taxId = taxId;
        partner.businessRegNum = regNum;
        partner.vatNumber = vatId;
        
        // Avanza allo step successivo
        partner.onboardingStep = 2; 
        
        await partner.save();

        res.json({ success: true, message: "Step 1 Completed" });

    } catch (error) {
        console.error("Errore Step 1:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
});

// 10. ROTTA: OTTIENI PROGRESSO PARTNER (Serve alla Dashboard per sapere quale step mostrare)
app.get('/api/partner-progress', async (req, res) => {
    try {
        const { email } = req.query;
        if(!email) return res.status(400).json({ success: false });
        const partner = await Partner.findOne({ where: { email } });
        if(!partner) return res.status(404).json({ success: false });
        res.json({ success: true, step: partner.onboardingStep, name: partner.firstName, city: partner.city });
    } catch (error) { res.status(500).json({ success: false }); }
});

// 11. ROTTA: ONBOARDING STEP 2 (FLEET INFO)
app.post('/api/partner-onboarding-step2', async (req, res) => {
    try {
        const { email, priorExperience, chauffeurCount, firstClassCount, businessClassCount, businessVanCount, fleetDescription } = req.body;

        console.log("🚗 Salvataggio flotta per:", email);

        const partner = await Partner.findOne({ where: { email } });
        if (!partner) return res.status(404).json({ success: false, message: "Partner not found" });

        // Aggiorna dati
        partner.priorExperience = priorExperience;
        partner.chauffeurCount = chauffeurCount;
        partner.firstClassCount = parseInt(firstClassCount) || 0;
        partner.businessClassCount = parseInt(businessClassCount) || 0;
        partner.businessVanCount = parseInt(businessVanCount) || 0;
        partner.fleetDescription = fleetDescription;
        
        // Avanza allo step successivo
        if(partner.onboardingStep < 3) partner.onboardingStep = 3; 
        
        await partner.save();

        res.json({ success: true, message: "Step 2 Completed" });

    } catch (error) {
        console.error("Errore Step 2:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
});

// 12. ROTTA: ONBOARDING STEP 3 - PART 1 (CHAUFFEUR)
app.post('/api/partner-onboarding-step3', async (req, res) => {
    try {
        const { email, chauffeurSameAsRep, chauffeurPhoneCode, chauffeurPhoneNumber, chauffeurLicenseId } = req.body;
        console.log("👮 Salvataggio Chauffeur per:", email);

        const partner = await Partner.findOne({ where: { email } });
        if (!partner) return res.status(404).json({ success: false });

        partner.chauffeurSameAsRep = chauffeurSameAsRep;
        partner.chauffeurPhoneCode = chauffeurSameAsRep ? null : chauffeurPhoneCode;
        partner.chauffeurPhoneNumber = chauffeurSameAsRep ? null : chauffeurPhoneNumber;
        partner.chauffeurLicenseId = chauffeurSameAsRep ? null : chauffeurLicenseId;
        
        // NON AVANZIAMO ANCORA LO STEP, PERCHÉ MANCA IL VEICOLO
        // partner.onboardingStep = 4; <--- RIMOSSO

        await partner.save();
        res.json({ success: true, message: "Chauffeur Saved" });
    } catch (error) {
        res.status(500).json({ success: false });
    }
});

// 13. ROTTA: ONBOARDING STEP 3 - PART 2 (VEHICLE)
app.post('/api/partner-onboarding-step3-vehicle', async (req, res) => {
    try {
        const { email, year, model, vClass, color, plate, vin } = req.body;
        console.log("🚘 Salvataggio Veicolo per:", email);

        const partner = await Partner.findOne({ where: { email } });
        if (!partner) return res.status(404).json({ success: false });

        partner.vehicleYear = year;
        partner.vehicleModel = model;
        partner.vehicleClass = vClass;
        partner.vehicleColor = color;
        partner.vehiclePlate = plate;
        partner.vehicleVIN = vin;

        // ORA SIAMO PRONTI PER LO STEP 4
        if(partner.onboardingStep < 4) partner.onboardingStep = 4;

        await partner.save();
        res.json({ success: true, message: "Step 3 Completed" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false });
    }
});

// 14. ROTTA: STEP 4A - DOCUMENTI CHAUFFEUR
app.post('/api/partner-onboarding-step4-chauffeur', upload.fields([
    { name: 'docDriverLicense', maxCount: 1 },
    { name: 'docKB', maxCount: 1 },
    { name: 'docRuolo', maxCount: 1 },
    { name: 'docProfilePic', maxCount: 1 }
]), async (req, res) => {
    try {
        const { email } = req.body;
        console.log("📄 Upload Doc Chauffeur per:", email);

        const partner = await Partner.findOne({ where: { email } });
        if (!partner) return res.status(404).json({ success: false });

        if (req.files['docDriverLicense']) partner.docDriverLicense = req.files['docDriverLicense'][0].path;
        if (req.files['docKB']) partner.docKB = req.files['docKB'][0].path;
        if (req.files['docRuolo']) partner.docRuolo = req.files['docRuolo'][0].path;
        if (req.files['docProfilePic']) partner.docProfilePic = req.files['docProfilePic'][0].path;

        await partner.save();
        res.json({ success: true, message: "Chauffeur Docs Saved" });

    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false });
    }
});

// 14. ROTTA: STEP 4A - DOCUMENTI CHAUFFEUR
app.post('/api/partner-onboarding-step4-chauffeur', upload.fields([
    { name: 'docDriverLicense', maxCount: 1 },
    { name: 'docKB', maxCount: 1 },
    { name: 'docRuolo', maxCount: 1 },
    { name: 'docProfilePic', maxCount: 1 }
]), async (req, res) => {
    try {
        const { email } = req.body;
        console.log("📄 Upload Doc Chauffeur per:", email);

        const partner = await Partner.findOne({ where: { email } });
        if (!partner) return res.status(404).json({ success: false });

        // Multer ha già salvato i file, qui salviamo solo i percorsi nel DB
        if (req.files['docDriverLicense']) partner.docDriverLicense = req.files['docDriverLicense'][0].path;
        if (req.files['docKB']) partner.docKB = req.files['docKB'][0].path;
        if (req.files['docRuolo']) partner.docRuolo = req.files['docRuolo'][0].path;
        if (req.files['docProfilePic']) partner.docProfilePic = req.files['docProfilePic'][0].path;

        await partner.save();
        res.json({ success: true, message: "Chauffeur Docs Saved" });

    } catch (error) {
        console.error("Errore upload chauffeur:", error);
        res.status(500).json({ success: false });
    }
});

// 15. ROTTA: STEP 4B - DOCUMENTI VEICOLO
app.post('/api/partner-onboarding-step4-vehicle', upload.fields([
    { name: 'docVehicleReg', maxCount: 1 },
    { name: 'docNCCLicense', maxCount: 1 },
    { name: 'docInsurance', maxCount: 1 },
    { name: 'docVehiclePhotos', maxCount: 1 }
]), async (req, res) => {
    try {
        const { email } = req.body;
        console.log("📄 Upload Doc Veicolo per:", email);

        const partner = await Partner.findOne({ where: { email } });
        if (!partner) return res.status(404).json({ success: false });

        if (req.files['docVehicleReg']) partner.docVehicleReg = req.files['docVehicleReg'][0].path;
        if (req.files['docNCCLicense']) partner.docNCCLicense = req.files['docNCCLicense'][0].path;
        if (req.files['docInsurance']) partner.docInsurance = req.files['docInsurance'][0].path;
        if (req.files['docVehiclePhotos']) partner.docVehiclePhotos = req.files['docVehiclePhotos'][0].path;

        // Avanza step e cambia status
        if(partner.onboardingStep < 5) partner.onboardingStep = 5;
        partner.status = 'PENDING_REVIEW'; 
        
        await partner.save();

        // Email Admin
        const mailOptions = {
            from: '"GIORIZZ System" <no-reply@giorizz.com>',
            to: 'giorizz.dev@gmail.com',
            subject: `🔔 NEW PARTNER APPLICATION: ${partner.companyName}`,
            html: `<h1>New Application Received</h1><p>Partner: ${partner.firstName} ${partner.lastName}</p><p>Docs ready for review.</p>`
        };
        try { await transporter.sendMail(mailOptions); } catch(e) {}

        res.json({ success: true, message: "Application Submitted" });

    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false });
    }
});
// AVVIO

// MODIFICA QUI: force: true cancella e ricrea le tabelle
sequelize.sync({ alter: true }).then(() => {
    app.listen(PORT, () => {
        console.log(`🚀 SERVER GIORIZZ ATTIVO SULLA PORTA ${PORT}`);
    });
});