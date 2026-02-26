/**
 * Import function triggers from their respective submodules:
 *
 * const {onCall} = require("firebase-functions/v2/https");
 * const {onDocumentWritten} = require("firebase-functions/v2/firestore");
 *
 * See a full list of supported triggers at https://firebase.google.com/docs/functions
 */

const {setGlobalOptions} = require("firebase-functions");
const functions = require("firebase-functions");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");
const express = require("express");
const cors = require("cors");

// For cost control, you can set the maximum number of containers that can be
// running at the same time. This helps mitigate the impact of unexpected
// traffic spikes by instead downgrading performance. This limit is a
// per-function limit. You can override the limit for each function using the
// `maxInstances` option in the function's options, e.g.
// `onRequest({ maxInstances: 5 }, (req, res) => { ... })`.
// NOTE: setGlobalOptions does not apply to functions using the v1 API. V1
// functions should each use functions.runWith({ maxInstances: 10 }) instead.
// In the v1 API, each function can only serve one request per container, so
// this will be the maximum concurrent request count.
setGlobalOptions({ maxInstances: 10 });

admin.initializeApp();
const db = admin.firestore();

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());

app.get('/', (req, res) => {
	res.json({ message: 'Functions API is running' });
});

app.get('/items', async (req, res) => {
	try {
		const snap = await db.collection('items').orderBy('createdAt', 'desc').get();
		const items = [];
		snap.forEach((doc) => items.push({ id: doc.id, ...doc.data() }));
		res.json(items);
	} catch (err) {
		logger.error(err);
		res.status(500).json({ error: err.message });
	}
});

app.post('/items', async (req, res) => {
	const data = req.body || {};
	if (!data.name) return res.status(400).json({ error: 'Missing required field: name' });
	try {
		const ref = await db.collection('items').add({
			name: data.name,
			meta: data.meta || null,
			createdAt: admin.firestore.FieldValue.serverTimestamp(),
		});
		const doc = await ref.get();
		res.status(201).json({ id: ref.id, ...doc.data() });
	} catch (err) {
		logger.error(err);
		res.status(500).json({ error: err.message });
	}
});

app.get('/items/:id', async (req, res) => {
	try {
		const doc = await db.collection('items').doc(req.params.id).get();
		if (!doc.exists) return res.status(404).json({ error: 'Not found' });
		res.json({ id: doc.id, ...doc.data() });
	} catch (err) {
		logger.error(err);
		res.status(500).json({ error: err.message });
	}
});

app.put('/items/:id', async (req, res) => {
	try {
		const data = req.body || {};
		await db.collection('items').doc(req.params.id).set({
			...data,
			updatedAt: admin.firestore.FieldValue.serverTimestamp(),
		}, { merge: true });
		const doc = await db.collection('items').doc(req.params.id).get();
		res.json({ id: doc.id, ...doc.data() });
	} catch (err) {
		logger.error(err);
		res.status(500).json({ error: err.message });
	}
});

app.delete('/items/:id', async (req, res) => {
	try {
		await db.collection('items').doc(req.params.id).delete();
		res.status(204).send();
	} catch (err) {
		logger.error(err);
		res.status(500).json({ error: err.message });
	}
});

// Export the Express app as a callable Cloud Function
exports.api = functions.https.onRequest(app);

// Also export the raw Express app for testing with supertest (if desired)
exports._app = app;
