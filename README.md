# Registrar's Desk — Timetable Builder (Frontend + Node API + MongoDB)

## Folder structure
```
timetable-app/
├── README.md
├── backend/
│   ├── package.json
│   ├── .env                  <- PORT and MONGO_URI
│   ├── .gitignore
│   ├── server.js             <- starts Express, connects MongoDB, mounts all routes
│   ├── config/db.js          <- MongoDB connection
│   ├── models/               <- MongoDB collections (Mongoose)
│   │   ├── schemaOptions.js
│   │   ├── Section.js  Teacher.js  Room.js  Allotment.js
│   │   └── Settings.js  Timetable.js
│   ├── routes/               <- API endpoints
│   │   ├── crud.js           (reusable GET/POST/PUT/DELETE)
│   │   ├── settings.js  state.js  timetable.js
│   │   └── lookup.js  export.js  seed.js
│   ├── utils/
│   │   ├── data.js           (load/save everything in MongoDB)
│   │   └── excel.js          (builds the .xlsx file)
│   ├── middleware/errorHandler.js
│   └── test/core.test.js     (database-free self-check)
├── frontend/
│   ├── index.html
│   ├── css/style.css
│   └── js/
│       ├── core.js           <- scheduler, room assignment, lookup rows (shared by browser AND backend)
│       └── app.js            <- the web page
└── postman/
    └── Timetable-API.postman_collection.json
```

## Run it
1. Install Node.js (LTS) and MongoDB Community Server (and make sure MongoDB is running).
2. In VS Code open this folder, then in the terminal:
   ```
   cd backend
   npm install
   npm run dev
   ```
3. Open http://localhost:5000 in your browser.

Optional database-free check: `npm run test:core`

## Postman
Import `postman/Timetable-API.postman_collection.json`
(Postman -> Import -> choose the file). Run folder "0. Quick start" first.
