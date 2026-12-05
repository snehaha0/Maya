const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");
const { GoogleGenAI } = require("@google/genai");
require("dotenv").config();
const genAI = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

const app = express();
const pendingBookings = new Map();
const pendingReschedules = new Map();
const pendingCancellations = new Map();
const bookingConversations = new Map();


app.use(cors());
app.use(express.json());

// PostgreSQL connection
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

pool.connect()
    .then((client) => {
        console.log("PostgreSQL connected successfully!");
        client.release();
    })
    .catch((err) => {
        console.error("PostgreSQL connection failed:", err.message);
    });

// Test route
app.get("/", (req, res) => {
    res.send("Maya AI Voice Agent Backend is running!");
});
// Get all appointments
app.get("/appointments", async (req, res) => {
    try {
        const { customer_phone, business_id } = req.query;

        if (!customer_phone || !business_id) {
            return res.status(400).json({
                error: "Customer phone and business ID are required"
            });
        }

        const result = await pool.query(
            `SELECT id, customer_name, customer_phone,
                    appointment_date, appointment_time,
                    doctor_name, status, business_id
             FROM appointments
             WHERE customer_phone = $1 AND business_id = $2
             ORDER BY appointment_date, appointment_time`,
            [customer_phone, business_id]
        );

        res.json(result.rows);
    } catch (error) {
        console.error("Error fetching appointments:", error.message);
        res.status(500).json({
            error: "Failed to fetch appointments"
        });
    }
});
app.get("/businesses", async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM businesses ORDER BY id"
        );

        res.json(result.rows);
    } catch (error) {
        console.error("Error fetching businesses:", error.message);
        res.status(500).json({
            error: "Failed to fetch businesses"
        });
    }
});
// Book a new appointment
app.post("/appointments", async (req, res) => {
    try {
        const {
            customer_name,
            customer_phone,
            appointment_date,
            appointment_time,
            business_id
        } = req.body;

        if (
            !customer_name ||
            !customer_phone ||
            !appointment_date ||
            !appointment_time ||
            !business_id
        ) {
            return res.status(400).json({
                error: "All appointment details and business ID are required"
            });
        }

        const result = await pool.query(
          `INSERT INTO appointments
(customer_name, customer_phone, appointment_date, appointment_time, business_id, doctor_name)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *`,
[
    pendingBooking.customer_name,
    pendingBooking.customer_phone,
    pendingBooking.appointment_date,
    pendingBooking.appointment_time,
    pendingBooking.business_id,
    pendingBooking.doctor_name
]
        );

        res.status(201).json({
            message: "Appointment booked successfully!",
            appointment: result.rows[0]
        });

    } catch (error) {
        console.error("Booking error:", error.message);
        res.status(500).json({
            error: "Failed to book appointment"
        });
    }
});

// Reschedule an appointment
app.put("/appointments/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const { appointment_date, appointment_time, customer_phone } = req.body;

       if (!appointment_date || !appointment_time || !customer_phone) {
            return res.status(400).json({
                error: "New appointment date and time are required"
            });
        }

        const result = await pool.query(
            `UPDATE appointments
             SET appointment_date = $1,
                 appointment_time = $2
             WHERE id = $3 AND status = 'booked' AND customer_phone = $4
             RETURNING *`,
           [appointment_date, appointment_time, id, customer_phone]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Active appointment not found"
            });
        }

        res.json({
            message: "Appointment rescheduled successfully!",
            appointment: result.rows[0]
        });

    } catch (error) {
        console.error("Rescheduling error:", error.message);
        res.status(500).json({
            error: "Failed to reschedule appointment"
        });
    }
});
// Cancel an appointment
app.delete("/appointments/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const result = await pool.query(
            `UPDATE appointments
             SET status = 'cancelled'
             WHERE id = $1 AND status = 'booked'
             RETURNING *`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Active appointment not found"
            });
        }

        res.json({
            message: "Appointment cancelled successfully!",
            appointment: result.rows[0]
        });

    } catch (error) {
        console.error("Cancellation error:", error.message);
        res.status(500).json({
            error: "Failed to cancel appointment"
        });
    }
});
// Test Gemini AI connection
app.get("/test-gemini", async (req, res) => {
    try {
        const response = await genAI.models.generateContent({
            model:  "gemini-3.5-flash-lite",
            contents: "Reply with exactly: Gemini connection successful!"
        });

        res.json({
            message: response.text
        });

    } catch (error) {
        console.error("Gemini API error:", error.message);

        res.status(500).json({
            error: error.message
        });
    }
});
// Maya AI Chat Endpoint
app.post("/chat", async (req, res) => {
    try {
       const { message, business_id, conversation_id } = req.body;
const customerPhone = req.body.customer_phone || null;

const conversationId = conversation_id || null;
const savedBooking = conversationId
    ? bookingConversations.get(conversationId) || {}
    : {};
        if (!message || typeof message !== "string") {
            return res.status(400).json({
                error: "Please provide a valid message"
            });
        }
        if (!business_id) {
    return res.status(400).json({
        error: "Business ID is required"
    });
}

const businessResult = await pool.query(
    "SELECT * FROM businesses WHERE id = $1",
    [business_id]
);

if (businessResult.rows.length === 0) {
    return res.status(404).json({
        error: "Business not found"
    });
}

const business = businessResult.rows[0];
const normalizedMessage = message.trim().toLowerCase();

const isConfirmation = /^(yes|yeah|yep|sure|please confirm|confirm|confirmed|that's correct|that is correct|go ahead|book it)\b/i.test(normalizedMessage);
if (isConfirmation) {
    if (!customerPhone) {
        return res.status(400).json({
            error: "Customer phone number is required"
        });
    }
const pendingReschedule = pendingReschedules.get(customerPhone);
const pendingCancellation = pendingCancellations.get(customerPhone);

if (pendingCancellation) {
   const cancelled = await pool.query(
    `UPDATE appointments
     SET status = 'cancelled'
     WHERE id = $1
     AND customer_phone = $2
     AND status = 'booked'
     AND business_id = $3
     RETURNING *`,
    [
        pendingCancellation.appointment_id,
        customerPhone,
        business_id
    ]
);

    if (cancelled.rows.length === 0) {
        pendingCancellations.delete(customerPhone);

        return res.status(404).json({
            error: "No matching active appointment found"
        });
    }

    pendingCancellations.delete(customerPhone);

    return res.json({
        intent: "cancel",
        reply: "Your appointment has been cancelled successfully!",
        appointment: cancelled.rows[0]
    });
}

if (pendingReschedule) {
    const updated = await pool.query(
        `UPDATE appointments
         SET appointment_date = $1,
             appointment_time = $2
         WHERE customer_phone = $3
         AND appointment_date = $4
         AND appointment_time = $5
         AND status = 'booked'
         AND business_id = $6
         RETURNING *`,
        [
            pendingReschedule.new_date,
            pendingReschedule.new_time,
            customerPhone,
            pendingReschedule.old_date,
            pendingReschedule.old_time,
            business_id
        ]
    );

    if (updated.rows.length === 0) {
        pendingReschedules.delete(customerPhone);
        return res.status(404).json({
            error: "No matching active appointment found"
        });
    }

    pendingReschedules.delete(customerPhone);

    return res.json({
        intent: "reschedule",
        reply: "Your appointment has been rescheduled successfully!",
        appointment: updated.rows[0]
    });
}
    const pendingBooking = pendingBookings.get(customerPhone);

    if (!pendingBooking) {
        return res.status(404).json({
            error: "No pending booking found"
        });
    }

    const booking = await pool.query(
    `INSERT INTO appointments
(customer_name, customer_phone, appointment_date, appointment_time, business_id, doctor_name)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *`,
[
    pendingBooking.customer_name,
    pendingBooking.customer_phone,
    pendingBooking.appointment_date,
    pendingBooking.appointment_time,
    pendingBooking.business_id,
    pendingBooking.doctor_name
]
);

    pendingBookings.delete(customerPhone);

    return res.json({
    intent: "book",
    reply: "Your appointment has been booked successfully!",
    appointment: booking.rows[0]
});
}


const response = await genAI.models.generateContent({
            model: "gemini-3.5-flash-lite",
            contents: `
You are Maya, an AI appointment assistant.

Analyze the customer's message and identify their intent.

Possible intents:
- book
- reschedule
- cancel
- faq
- other

Return ONLY valid JSON in this format:

{
    "intent": "book",
    "confirmed": false,
    "reply": "Your friendly response to the customer",
    "customer_name": null,
    "customer_phone": null,
    "doctor_name": null,
    "appointment_date": null,
    "appointment_time": null,
    "existing_appointment_date": null,
    "existing_appointment_time": null,
    "cancel_appointment_date": null,
    "cancel_appointment_time": null,
    "faq_category": null
}
Rules:
1. Extract only details explicitly provided by the customer.
2. Use null for missing information.
3. Never invent customer details.
4. Ask politely for missing booking information.
4a. For new bookings, ask which doctor the customer wants to visit.
4e. For a new booking, collect details in this exact order:
    1. Doctor name
    2. Customer name
    3. Customer phone number
    4. Appointment date
    5. Appointment time

4f. Ask only ONE question at a time.
4g. If the doctor name is missing, ask:
    "Which doctor would you like to visit?"
4h. Never ask for all missing details in one message.
4i. Remember details already provided in the current conversation.
4j. When the customer gives a date without a year, use the current year (2026).
4k. Never use a past year for a new appointment.
4l. If the customer explicitly gives a year, preserve that year.
4m. Return appointment_date in YYYY-MM-DD format.
4b. Available doctors are:
    - Dr. Ananya Rao
    - Dr. Rohan Mehta
    - Dr. Priya Nair
4c. Extract the selected doctor's full name into doctor_name.
4d. Never invent or assume a doctor selection.
5. Never claim an appointment has been booked,
   rescheduled or cancelled.
6. Keep replies short and conversational.
7. Set "confirmed" to true only when the customer explicitly confirms the appointment date and time.
8. For rescheduling, extract the customer's existing appointment date and time into existing_appointment_date and existing_appointment_time. Extract the requested new date and time into appointment_date and appointment_time.
9. For cancellation, extract the date and time of the appointment the customer wants to cancel into cancel_appointment_date and cancel_appointment_time. Do not assume which appointment if the customer has multiple active appointments; ask them to specify.
10. If the customer asks a general question about the business, set intent to "faq" and identify the topic in faq_category. Do not treat general business questions as booking, rescheduling, or cancellation requests.
Business information:
Business name: ${business.business_name}
Business type: ${business.business_type}
Address: ${business.address}
Phone: ${business.phone}
Opening hours: ${business.opening_hours}
Services: ${JSON.stringify(business.services)}
FAQs: ${JSON.stringify(business.faqs)}

Use only the business information provided above when answering business questions. If information is unavailable, say you don't have that information.
Previous booking details collected in this conversation:
${JSON.stringify(savedBooking)}

If a booking is already in progress, treat the customer's latest message
as an answer to the booking questions. Keep the intent as "book".
Use the previous booking details together with the latest message.
Do not ask again for details that have already been provided.
Customer message: ${message}
            `,
            config: {
                responseMimeType: "application/json"
            }
        });

       
const result = JSON.parse(response.text);


const convertTime = (value) => {
    if (!value) return null;

    const timeText = String(value)
        .trim()
        .toUpperCase()
        .replace(/\./g, '')
        .replace(/\s+/g, ' ');

    const match = timeText.match(
        /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/
    );

    if (!match) return value;

    const hour = (Number(match[1]) % 12) +
        (match[3] === "PM" ? 12 : 0);

    const minute = match[2] || "00";

    return `${String(hour).padStart(2, "0")}:${minute}:00`;
};


const convertDate = (value) => {
    if (!value) return null;

    const dateText = String(value).trim();

    if (/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
        return dateText;
    }

    const match = dateText.match(
        /^([A-Za-z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))?$/
    );

    if (!match) return null;

    const monthDate = new Date(`${match[1]} 1, 2000`);

    if (Number.isNaN(monthDate.getTime())) return null;

    const month = monthDate.getMonth();
    const day = Number(match[2]);
    const year = Number(match[3] || new Date().getFullYear());

    const daysInMonth = new Date(year, month + 1, 0).getDate();

    if (day < 1 || day > daysInMonth) return null;

    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};
if (
    /human|real person|representative|talk to someone|speak to someone|staff|receptionist/i.test(message)
) {
    return res.json({
        intent: "human_handoff",
        reply: "Of course! You can speak with our clinic team at 9000000002. They will be happy to assist you."
    });
}
    
if (result.intent === "faq") {
    return res.json({
        intent: "faq",
        reply: result.reply
    });
}
        if (result.intent === "reschedule") {
    if (
        !customerPhone ||
        !result.existing_appointment_date ||
        !result.existing_appointment_time ||
        !result.appointment_date ||
        !result.appointment_time
    ) {
        return res.json({
            intent: "reschedule",
            reply: "Please provide your phone number, existing appointment date and time, and your preferred new date and time."
        });
    }

   
    const oldTime = convertTime(result.existing_appointment_time);
    const newTime = convertTime(result.appointment_time);

   

const existing = await pool.query(
    `SELECT id FROM appointments
     WHERE customer_phone = $1
     AND appointment_date = $2
     AND appointment_time = $3
     AND status = 'booked'
     AND business_id = $4`,
    [
        customerPhone,
        result.existing_appointment_date,
        oldTime,
        business_id
    ]
);

if (existing.rows.length === 0) {
    return res.status(404).json({
        error: "No matching active appointment found"
    });
}

pendingReschedules.set(customerPhone, {
    old_date: result.existing_appointment_date,
    old_time: oldTime,
    new_date: result.appointment_date,
    new_time: newTime
});

return res.json({
    intent: "reschedule",
    confirmed: false,
    reply: `Please confirm: should I reschedule your appointment from ${result.existing_appointment_date} at ${oldTime} to ${result.appointment_date} at ${newTime}?`
});
}

if (result.intent === "cancel") {
    if (
        !customerPhone ||
        !result.cancel_appointment_date ||
        !result.cancel_appointment_time
    ) {
        return res.json({
            intent: "cancel",
            confirmed: false,
            reply: "Please provide your phone number and the date and time of the appointment you want to cancel."
        });
    }

    const cancelTime = convertTime(result.cancel_appointment_time);

   const existingAppointment = await pool.query(
    `SELECT id, customer_name, appointment_date, appointment_time
     FROM appointments
     WHERE customer_phone = $1
     AND appointment_date = $2
     AND appointment_time = $3
     AND status = 'booked'
     AND business_id = $4`,
    [
        customerPhone,
        result.cancel_appointment_date,
        cancelTime,
        business_id
    ]
);

    if (existingAppointment.rows.length === 0) {
        return res.json({
            intent: "cancel",
            confirmed: false,
            reply: "I couldn't find an active appointment matching those details. Please check the date and time."
        });
    }

    if (existingAppointment.rows.length > 1) {
        return res.json({
            intent: "cancel",
            confirmed: false,
            reply: "You have multiple appointments matching those details. Please contact our team for help."
        });
    }

    const appointment = existingAppointment.rows[0];

    pendingCancellations.set(customerPhone, {
        appointment_id: appointment.id
    });

 return res.json({
    intent: "cancel",
    confirmed: false,
    reply: `Please confirm: should I cancel your appointment on ${appointment.appointment_date} at ${appointment.appointment_time}?`
});
}
     
if (result.intent === "book" || savedBooking.booking_active) {
    const bookingDetails = {
        ...savedBooking,
        booking_active: true
    };

    const fields = [
        "doctor_name",
        "customer_name",
        "customer_phone",
        "appointment_date",
        "appointment_time"
    ];

    // Remember every new answer without losing earlier answers.
    for (const field of fields) {
        if (
            result[field] !== null &&
            result[field] !== undefined &&
            String(result[field]).trim() !== ""
        ) {
            bookingDetails[field] = String(result[field]).trim();
        }
    }// If the customer did not specify a year, ignore any year Gemini added.
if (
    result.appointment_date &&
    !/\b(?:19|20)\d{2}\b/.test(message)
) {
    const rawDate = String(result.appointment_date).trim();

    const isoMatch = rawDate.match(/^\d{4}-(\d{2})-(\d{2})$/);

    if (isoMatch) {
        const months = [
            "January", "February", "March", "April",
            "May", "June", "July", "August",
            "September", "October", "November", "December"
        ];

        bookingDetails.appointment_date =
            `${months[Number(isoMatch[1]) - 1]} ${Number(isoMatch[2])}`;
    } else {
        bookingDetails.appointment_date =
            rawDate.replace(/,?\s+\d{4}\s*$/, "");
    }
}

    // Use the phone number already supplied by the frontend if available.
    if (!bookingDetails.customer_phone && customerPhone) {
        bookingDetails.customer_phone = customerPhone;
    }
const selectedDoctor = [
    "Dr. Ananya Rao",
    "Dr. Rohan Mehta",
    "Dr. Priya Nair"
].find(doctor =>
    message.toLowerCase().includes(doctor.toLowerCase()) ||
    message.toLowerCase().includes(
        doctor.replace(/^Dr\.\s*/i, "").toLowerCase()
    )
);

if (selectedDoctor) {
    bookingDetails.doctor_name = selectedDoctor;
}
    // Accept only the clinic's listed doctors.
    const availableDoctors = [
        "Dr. Ananya Rao",
        "Dr. Rohan Mehta",
        "Dr. Priya Nair"
    ];

    if (
        bookingDetails.doctor_name &&
        !availableDoctors.includes(bookingDetails.doctor_name)
    ) {
        bookingDetails.doctor_name = null;
    }

    // Save the current conversation details.
    if (conversationId) {
        bookingConversations.set(conversationId, bookingDetails);
    }

    // Ask for only the next missing detail.
    const questions = {
        doctor_name: "Which doctor would you like to visit?",
        customer_name: "May I have your name?",
        customer_phone: "What is your phone number?",
        appointment_date: "What date would you prefer?",
        appointment_time: "What time would you prefer?"
    };

    const missingField = fields.find(
        field => !bookingDetails[field]
    );

    if (missingField) {
        return res.json({
            intent: "book",
            confirmed: false,
            customer_phone: bookingDetails.customer_phone || null,
            reply: questions[missingField]
        });
    }

    const bookingPhone = bookingDetails.customer_phone;
    const appointmentTime = convertTime(
        bookingDetails.appointment_time
    );
    const appointmentDate = convertDate(
        bookingDetails.appointment_date
    );

    if (!appointmentDate) {
        return res.json({
            intent: "book",
            confirmed: false,
            customer_phone: bookingPhone,
            reply: "I couldn't understand that date. What date would you prefer?"
        });
    }

    // All details are collected. Wait for customer confirmation.
    pendingBookings.set(bookingPhone, {
        customer_name: bookingDetails.customer_name,
        customer_phone: bookingPhone,
        doctor_name: bookingDetails.doctor_name,
        appointment_date: appointmentDate,
        appointment_time: appointmentTime,
        business_id: business_id
    });

    if (conversationId) {
        bookingConversations.delete(conversationId);
    }

    return res.json({
        intent: "book",
        confirmed: false,
        customer_phone: bookingPhone,
        reply: `Please confirm: should I book your appointment with ${bookingDetails.doctor_name} on ${bookingDetails.appointment_date} at ${appointmentTime}?`
    });
}


    } catch (error) {
        console.error("Chat error:", error.message);

        res.status(500).json({
            error: "Maya could not process your message"
        });
    }
});
       
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});