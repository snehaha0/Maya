import { useState, useEffect, useRef } from 'react';
import './App.css';

const DOCS = [
  { id: 'ananya', n: 'Dr. Ananya Rao', r: 'General dentist', i: 'AR' },
  { id: 'rohan', n: 'Dr. Rohan Mehta', r: 'Orthodontist · braces and aligners', i: 'RM' },
  { id: 'priya', n: 'Dr. Priya Nair', r: 'Root canal specialist', i: 'PN' },
];

const TIMES = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30',
  '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00', '17:30',
];

const SERVICES = [
  'Dental Checkup',
  'Cleaning',
  'Consultation',
];

const keyOf = (d) =>
  d.getFullYear() +
  '-' +
  String(d.getMonth() + 1).padStart(2, '0') +
  '-' +
  String(d.getDate()).padStart(2, '0');

const parseKey = (k) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const fmtD = (k) =>
  parseKey(k).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'long' });

const fmtT = (t) => {
  const [h, m] = t.split(':').map(Number);
  return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' am' : ' pm');
};

const getDoc = (id) => DOCS.find((d) => d.id === id);

const getToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

const hashStr = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

const speak = (t) => {
  try {
    window.speechSynthesis.cancel();

    const speakWithFemaleVoice = () => {
      const u = new SpeechSynthesisUtterance(t);
      const voices = window.speechSynthesis.getVoices();

      const femaleVoice =
        voices.find(v => v.name === 'Google UK English Female') ||
        voices.find(v => v.name.includes('Zira'));

      if (femaleVoice) {
        u.voice = femaleVoice;
        u.lang = femaleVoice.lang;
      }

      window.speechSynthesis.speak(u);
    };

    if (window.speechSynthesis.getVoices().length) {
      speakWithFemaleVoice();
    } else {
      window.speechSynthesis.onvoiceschanged = speakWithFemaleVoice;
    }
  } catch (e) {
    console.error('Speech error:', e);
  }
};

export default function App() {
  const [bookings, setBookings] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('maya_bookings') || '[]');
    } catch {
      return [];
    }
  });
  const [businesses, setBusinesses] = useState([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState('');
  const [businessError, setBusinessError] = useState('');
  const selectedBusiness = businesses.find(
  (business) => String(business.id) === selectedBusinessId
) || businesses[0];

  const [isOpen, setIsOpen] = useState(false);
  const [flow, setFlow] = useState(null);
  const [step, setStep] = useState(null);
  const [month, setMonth] = useState(() => new Date(getToday().getFullYear(), getToday().getMonth(), 1));
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedTime, setSelectedTime] = useState(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState('');
  const [editId, setEditId] = useState(null);
  const [result, setResult] = useState(null);

  const [status, setStatus] = useState('Tap the mic to start');
  const [heard, setHeard] = useState('');
  const [chatInput, setChatInput] = useState('');
 const [listening, setListening] = useState(false);
 const [showVoiceDoctors, setShowVoiceDoctors] = useState(false);
const recRef = useRef(null);
const conversationIdRef = useRef(
  `maya-${Date.now()}-${Math.random().toString(36).slice(2)}`
);

  useEffect(() => {
    try {
      localStorage.setItem('maya_bookings', JSON.stringify(bookings));
    } catch {
      // ignore storage errors
    }
  }, [bookings]);
  useEffect(() => {
  fetch('http://localhost:5000/businesses')
    .then((response) => {
      if (!response.ok) {
        throw new Error('Failed to load businesses');
      }
      return response.json();
    })
    .then((data) => {
      setBusinesses(data);
      setSelectedBusinessId('2');
    })
    .catch((error) => {
      console.error('Business loading error:', error);
      setBusinessError('Could not load businesses. Please try again.');
    });
}, []);

  const isTaken = (d, date, t) =>
    hashStr(d + date + t) % 4 === 0 ||
    bookings.some((b) => b.id !== editId && b.doc === d && b.date === date && b.time === t);

  const openFlow = (f) => {
    const t = getToday();
    setFlow(f);
    setMonth(new Date(t.getFullYear(), t.getMonth(), 1));
    setSelectedDoc(null);
    setSelectedDate(null);
    setSelectedTime(null);
    setName('');
    setPhone('');
    setErr('');
    setEditId(null);
    setResult(null);

    if (f === 'book') setStep('doctor');
   else if (f === 'resched' || f === 'cancel') setStep('lookup');

    setIsOpen(true);
    const msgs = {
      book: 'Sure. Which doctor would you like to see?',
      resched: 'Which appointment would you like to move?',
      cancel: 'Which appointment would you like to cancel?',
      hours: 'Here are our hours and location.',
      services: 'Here is what we offer.',
    };
    setStatus(msgs[f]);
    speak(msgs[f]);
  };

  const closeModal = () => {
    setIsOpen(false);
    setStatus('Tap the mic to start');
  };

  const routeVoice = async (transcript) => {
  const message = transcript.trim();
  if (!message) return;

  setStatus('Maya is thinking...');

  try {
    const response = await fetch('http://localhost:5000/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
     body: JSON.stringify({
  message,
  business_id: 2,
  customer_phone: phone.trim() || null,
  conversation_id: conversationIdRef.current,
}),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Maya could not process your message.');
    }

    if (data.customer_phone) {
      setPhone(data.customer_phone);
    }

    setStatus(data.reply || 'I received your message.');
    setShowVoiceDoctors(
  data.reply?.toLowerCase().includes('which doctor') || false
);
    speak(data.reply || 'I received your message.');
  } catch (error) {
    console.error('Maya chat error:', error);
    setStatus('Sorry, I could not connect to Maya. Please try again.');
  }
};
const handleTextChat = (e) => {
  e.preventDefault();

  const message = chatInput.trim();
  if (!message) return;

  setChatInput('');
  routeVoice(message);
};
  const handleMicClick = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setStatus('Voice needs Chrome or Edge. Tap a feature instead.');
      return;
    }
    if (listening && recRef.current) {
      recRef.current.stop();
      return;
    }
    const rec = new SR();
    rec.lang = 'en-IN';
    rec.interimResults = true;
    rec.onstart = () => {
      setListening(true);
      setStatus('Listening…');
      setHeard('');
    };
    rec.onresult = (e) => {
      const r = e.results[e.results.length - 1];
      setHeard('“' + r[0].transcript + '”');
      if (r.isFinal) routeVoice(r[0].transcript);
    };
    rec.onerror = () => setStatus('I couldn’t hear you. Check mic permission and try again.');
    rec.onend = () => setListening(false);
    recRef.current = rec;
    rec.start();
  };

 
const handleConfirmBook = async () => {
  if (!name.trim()) {
    setErr('Please enter your name.');
    return;
  }

  if (!/^\+?\d[\d\s-]{7,}$/.test(phone.trim())) {
    setErr('Please enter a valid phone number.');
    return;
  }

  setErr('');

  const newBooking = {
    id: Date.now(),
    doc: selectedDoc,
    date: selectedDate,
    time: selectedTime,
    name: name.trim(),
    phone: phone.trim(),
  };

  try {
    const response = await fetch('http://localhost:5000/appointments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        customer_name: newBooking.name,
        customer_phone: newBooking.phone,
        appointment_date: newBooking.date,
        appointment_time: newBooking.time,
        status: 'booked',
        business_id: 2,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Could not save your appointment.');
    }

      const savedBooking = {
      ...newBooking,
      id: data.appointment.id,
    };

    setBookings((prev) => [...prev, savedBooking]);
    setResult(savedBooking);
    setStep('done');
setBookings((prev) => [...prev, savedBooking]);
setResult(savedBooking);
setStep('const handleConfirmDone');
    const msg =
      'Booked with ' +
      getDoc(newBooking.doc).n +
      ' on ' +
      fmtD(newBooking.date) +
      ' at ' +
      fmtT(newBooking.time) +
      '.';

    setStatus(msg);
    speak(msg);

  } catch (error) {
    console.error('Booking error:', error);
    setErr(error.message || 'Unable to book your appointment. Please try again.');
  }
};
  const loadCustomerAppointments = async () => {
    try {
      setErr('');

      const response = await fetch(
        `http://localhost:5000/appointments?customer_phone=${encodeURIComponent(phone.trim())}&business_id=2`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Could not find appointments.');
      }

      const activeBookings = data
        .filter((a) => a.status === 'booked')
        .map((a) => {
          const dateObj = new Date(a.appointment_date);

          const date = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).format(dateObj);

          return {
            id: a.id,
            name: a.customer_name,
            phone: a.customer_phone,
            doc: DOCS.find((d) => d.n === a.doctor_name)?.id,
            date,
            time: String(a.appointment_time).slice(0, 5),
          };
        });

      setBookings(activeBookings);
      setStep('pick');
      } catch (error) {
      console.error('Appointment lookup error:', error);
      setErr(error.message || 'Unable to load appointments.');
    }
  };

  const handleConfirmMove = async () => {
    try {
      setErr('');

      const response = await fetch(
        `http://localhost:5000/appointments/${editId}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            appointment_date: selectedDate,
            appointment_time: selectedTime,
            customer_phone: phone.trim(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Could not reschedule appointment.');
      }

      const updatedBooking = {
        ...bookings.find((b) => b.id === editId),
        date: selectedDate,
        time: selectedTime,
      };

      setBookings((prev) =>
        prev.map((b) => b.id === editId ? updatedBooking : b)
      );

      setResult(updatedBooking);
      setStep('done');

      const msg = 'Moved to ' + fmtD(selectedDate) + ' at ' + fmtT(selectedTime) + '.';
      setStatus(msg);
      speak(msg);
    } catch (error) {
      console.error('Rescheduling error:', error);
      setErr(error.message || 'Unable to reschedule.');
    }
  };
    

   const handleCancelBooking = async () => {
    try {
      setErr('');

      const response = await fetch(
        `http://localhost:5000/appointments/${editId}`,
        {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            customer_phone: phone.trim(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Could not cancel appointment.');
      }

      setBookings((prev) => prev.filter((b) => b.id !== editId));
      setStep('cancelled');

      const msg = 'Your appointment has been cancelled.';
      setStatus(msg);
      speak(msg);
    } catch (error) {
      console.error('Cancellation error:', error);
      setErr(error.message || 'Unable to cancel appointment.');
    }
  };
  const renderCrumbs = () => {
    const items = [
      selectedDoc && getDoc(selectedDoc)?.n,
      selectedDate && fmtD(selectedDate),
      selectedTime && fmtT(selectedTime),
    ].filter(Boolean);
    if (!items.length) return null;
    return (
      <div className="crumbs">
        {items.map((x, idx) => (
          <span key={idx}>{x}</span>
        ))}
      </div>
    );
  };

  const renderCalendar = () => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const t = getToday();
    const atStart = month.getFullYear() === t.getFullYear() && month.getMonth() === t.getMonth();

    const blanks = Array.from({ length: first.getDay() }, (_, i) => <div key={'b-' + i} />);
    const days = Array.from({ length: daysInMonth }, (_, idx) => {
      const d = idx + 1;
      const dt = new Date(month.getFullYear(), month.getMonth(), d);
      const k = keyOf(dt);
      const off = dt < t || dt.getDay() === 0;
      const cls =
        'd' + (k === keyOf(t) ? ' today' : '') + (k === selectedDate ? ' sel' : '');
      return (
        <button
          key={k}
          className={cls}
          disabled={off}
          onClick={() => {
            setSelectedDate(k);
            setSelectedTime(null);
          }}
        >
          {d}
        </button>
      );
    });

    return (
      <>
        <div className="cal-h">
          <button
            className="nav"
            disabled={atStart}
            aria-label="Previous month"
            onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          >
            ‹
          </button>
          <b>{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</b>
          <button
            className="nav"
            aria-label="Next month"
            onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          >
            ›
          </button>
        </div>
        <div className="grid">
          {'SMTWTFS'.split('').map((w, i) => (
            <div key={i} className="w">
              {w}
            </div>
          ))}
          {blanks}
          {days}
        </div>
        <p className="lead" style={{ marginTop: 10 }}>
          We’re closed on Sundays.
        </p>
      </>
    );
  };

  const renderSlots = () => {
    const now = new Date();
    const isToday = selectedDate === keyOf(getToday());
    const renderGroup = (list) =>
      list.map((t) => {
        const [h, mi] = t.split(':').map(Number);
        const past = isToday && h * 60 + mi <= now.getHours() * 60 + now.getMinutes();
        const off = past || isTaken(selectedDoc, selectedDate, t);
        return (
          <button
            key={t}
            className={'slot' + (t === selectedTime ? ' sel' : '')}
            disabled={off}
            onClick={() => setSelectedTime(t)}
          >
            {fmtT(t)}
          </button>
        );
      });

    return (
      <>
        <p className="pm">Morning</p>
        <div className="slots">{renderGroup(TIMES.filter((t) => +t.slice(0, 2) < 13))}</div>
        <p className="pm">Afternoon</p>
        <div className="slots">{renderGroup(TIMES.filter((t) => +t.slice(0, 2) >= 13))}</div>
      </>
    );
  };

  return (
    <div className="app-shell">
      <aside>
        <div className="brand">
          <div className="logo">🎙</div>
          <div>
            <h1>Maya</h1>
            <p>Your voice, your health, your care</p>
          </div>
        </div>
        <p className="hint">Tap a feature, or just say it out loud.</p>
       
        <button className="feat" onClick={() => openFlow('book')}>
          <i>📅</i>
          <div>
            <b>Book an appointment</b>
            <span>Pick a day and time</span>
          </div>
        </button>
        <button className="feat" onClick={() => openFlow('resched')}>
          <i>🔁</i>
          <div>
            <b>Reschedule</b>
            <span>Move your visit</span>
          </div>
        </button>
        <button className="feat" onClick={() => openFlow('cancel')}>
          <i>🗓</i>
          <div>
            <b>Cancel</b>
            <span>Free up your slot</span>
          </div>
        </button>
        <button className="feat" onClick={() => openFlow('hours')}>
          <i>🕘</i>
          <div>
            <b>Hours and location</b>
            <span>When and where to find us</span>
          </div>
        </button>
        <button className="feat" onClick={() => openFlow('services')}>
          <i>🦷</i>
          <div>
            <b>Services and prices</b>
            <span>What we offer</span>
          </div>
        </button>
      </aside>

      <main>
        <h2>Hello, I’m Maya.</h2>
        <p className="sub">
         {selectedBusiness?.business_name || 'Maya'}. Tap the mic and talk to me like you would on a phone call.
        </p>
        <button
          className={'mic' + (listening ? ' on' : '')}
          aria-label="Tap to talk"
          onClick={handleMicClick}
        >
          🎙
        </button>
        <div id="status">{status}</div>
<div id="heard">{heard}</div>
<form className="chat-form" onSubmit={handleTextChat}>
  <input
    type="text"
    value={chatInput}
    onChange={(e) => setChatInput(e.target.value)}
    placeholder="Type your message to Maya..."
  />
  <button type="submit" disabled={!chatInput.trim()}>
    Send
  </button>
</form>

{showVoiceDoctors && (
  <div className="docs">
    {DOCS.map((d) => (
      <button
        key={d.id}
        className="doc"
        onClick={() => {
          setShowVoiceDoctors(false);
          routeVoice(d.n);
        }}
      >
        <div className="av">{d.i}</div>
        <div>
          <b>{d.n}</b>
          <span>{d.r}</span>
        </div>
      </button>
    ))}
  </div>
)}
      </main>

      <div id="ov" className={isOpen ? 'open' : ''} onClick={(e) => e.target.id === 'ov' && closeModal()}>
        <div id="sheet" role="dialog" aria-modal="true">
          <button className="x" onClick={closeModal} aria-label="Close">
            ✕
          </button>

          {flow === 'hours' && (
            <>
              <h3>Hours and location</h3>
              <p className="lead">Come by any time we’re open.</p>
              <ul className="list">
                <li>
                  <span>Monday to Saturday</span>
                  <b>9:00 am – 7:00 pm</b>
                </li>
                
                <li>
                  <span>Sunday</span>
                  <b>Closed</b>
                </li>
              </ul>
              <div className="sum">
                {selectedBusiness?.business_name}
<br />
{selectedBusiness?.address}
<br />
Phone: {selectedBusiness?.phone}
<br />
{selectedBusiness?.opening_hours}
              </div>
            </>
          )}

          {flow === 'services' && (
  <>
    <h3>Our Services</h3>
    <p className="lead">Please contact our clinic for service details and pricing.</p>
    <ul className="list">
      {SERVICES.map((srv) => (
        <li key={srv}>
          <span>{srv}</span>
        </li>
      ))}
    </ul>
  </>
)}          {(flow === 'resched' || flow === 'cancel') && step === 'lookup' && (
            <>
              <h3>
                {flow === 'cancel' ? 'Cancel an appointment' : 'Reschedule appointment'}
              </h3>
              <p className="lead">
                Enter the phone number used when booking your appointment.
              </p>

              <form onSubmit={(e) => {
                e.preventDefault();
                loadCustomerAppointments();
              }}>
                <label htmlFor="lookupPhone">Phone number</label>
                <input
                  id="lookupPhone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter your phone number"
                  required
                />

                {err && <p className="error">{err}</p>}

                <div className="row">
                  <button className="btn" type="submit" disabled={!phone.trim()}>
                    Find my appointments
                  </button>
                </div>
              </form>
            </>
          )}
          {(flow === 'book' || step === 'date' || step === 'time' || (step === 'done' && flow === 'resched')) && (
            <>
              {step === 'doctor' && (
                <>
                  <h3>Book an appointment</h3>
                  <p className="lead">Which doctor would you like to see?</p>
                  <div className="docs">
                    {DOCS.map((d) => (
                      <button
                        key={d.id}
                        className={'doc' + (selectedDoc === d.id ? ' sel' : '')}
                        onClick={() => {
                          setSelectedDoc(d.id);
                          setStep('date');
                        }}
                      >
                        <div className="av">{d.i}</div>
                        <div>
                          <b>{d.n}</b>
                          <span>{d.r}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {step === 'date' && (
                <>
                  <h3>{flow === 'book' ? 'Book an appointment' : 'Reschedule'}</h3>
                  <p className="lead">Pick a day.</p>
                  {renderCrumbs()}
                  {renderCalendar()}
                  <div className="row">
                    <button
                      className="btn ghost"
                      onClick={() => setStep(flow === 'book' ? 'doctor' : 'pick')}
                    >
                      Back
                    </button>
                    <button className="btn" disabled={!selectedDate} onClick={() => setStep('time')}>
                      Choose a time
                    </button>
                  </div>
                </>
              )}

              {step === 'time' && (
                <>
                  <h3>{flow === 'book' ? 'Book an appointment' : 'Reschedule'}</h3>
                  <p className="lead">Pick a time. Crossed-out times are taken.</p>
                  {renderCrumbs()}
                  {renderSlots()}
                  <div className="row">
                    <button className="btn ghost" onClick={() => setStep('date')}>
                      Back
                    </button>
                    <button
                      className="btn"
                      disabled={!selectedTime}
                      onClick={() => (flow === 'book' ? setStep('details') : handleConfirmMove())}
                    >
                      {flow === 'book' ? 'Continue' : 'Move my appointment'}
                    </button>
                  </div>
                </>
              )}

              {step === 'details' && (
                <>
                  <h3>Book an appointment</h3>
                  <p className="lead">Last step. Who is this visit for?</p>
                  {renderCrumbs()}
                  <label htmlFor="nm">Your name</label>
                  <input
                    id="nm"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                  />
                  <label htmlFor="ph">Phone number</label>
                  <input
                    id="ph"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    inputMode="tel"
                    autoComplete="tel"
                  />
                  <div className="err">{err}</div>
                  <div className="row">
                    <button className="btn ghost" onClick={() => setStep('time')}>
                      Back
                    </button>
                    <button className="btn" onClick={handleConfirmBook}>
                      Confirm booking
                    </button>
                  </div>
                </>
              )}

              {step === 'done' && result && (
                <>
                  <div className="center">
                    <div className="ok">✓</div>
                    <h3 style={{ margin: 0 }}>
                      {flow === 'book' ? 'You’re booked' : 'Appointment moved'}
                    </h3>
                  </div>
                  <div className="sum">
                    <b>{getDoc(result.doc)?.n}</b>
                    <br />
                    {fmtD(result.date)} at {fmtT(result.time)}
                    <br />
                    {result.name} · {result.phone}
                  </div>
                  <div className="row">
                    <button className="btn" onClick={closeModal}>
                      Done
                    </button>
                  </div>
                </>
              )}
            </>
          )}

          {(flow === 'resched' || flow === 'cancel') &&
            step !== 'date' &&
            step !== 'time' &&
            step !== 'done' && (
              <>
                {step === 'pick' && (
                  <>
                    <h3>{flow === 'cancel' ? 'Cancel an appointment' : 'Reschedule'}</h3>
                    <p className="lead">{bookings.length ? 'Choose the appointment.' : ''}</p>
                    {bookings.length ? (
                      bookings.map((b) => (
                        <div className="bk" key={b.id}>
                          <div>
                            <b>{getDoc(b.doc)?.n}</b>
                            <small>
                              {fmtD(b.date)} at {fmtT(b.time)}
                            </small>
                          </div>
                          <button
                            onClick={() => {
                              setEditId(b.id);
                              if (flow === 'cancel') {
                                setStep('confirmCancel');
                              } else {
                                setSelectedDoc(b.doc);
                                setSelectedDate(b.date);
                                setSelectedTime(null);
                                setStep('date');
                              }
                            }}
                          >
                            {flow === 'cancel' ? 'Cancel' : 'Move'}
                          </button>
                        </div>
                      ))
                    ) : (
                      <>
                        <div className="sum center">You have no upcoming appointments.</div>
                        <div className="row">
                          <button className="btn" onClick={() => openFlow('book')}>
                            Book an appointment
                          </button>
                        </div>
                      </>
                    )}
                  </>
                )}

                {step === 'confirmCancel' && (
                  <>
                    <h3>Cancel this visit?</h3>
                    <p className="lead">This frees up your slot.</p>
                    {(() => {
                      const b = bookings.find((x) => x.id === editId);
                      if (!b) return null;
                      return (
                        <div className="sum">
                          <b>{getDoc(b.doc)?.n}</b>
                          <br />
                          {fmtD(b.date)} at {fmtT(b.time)}
                        </div>
                      );
                    })()}
                    <div className="row">
                      <button className="btn ghost" onClick={() => setStep('pick')}>
                        Keep it
                      </button>
                      <button className="btn bad" onClick={handleCancelBooking}>
                        Yes, cancel
                      </button>
                    </div>
                  </>
                )}

                {step === 'cancelled' && (
                  <div className="center">
                    <div className="ok">✓</div>
                    <h3 style={{ margin: 0 }}>Appointment cancelled</h3>
                    <p className="lead">Your slot has been freed up.</p>
                    <div className="row">
                      <button className="btn" onClick={closeModal}>
                        Done
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
        </div>
      </div>
    </div>
  );
}



