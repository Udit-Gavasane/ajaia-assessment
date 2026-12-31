import { createApp } from './app.js';
import { openDb } from './db.js';

const port = Number(process.env.PORT) || 3180;
createApp(openDb()).listen(port, () => console.log(`Server on http://localhost:${port}`));
