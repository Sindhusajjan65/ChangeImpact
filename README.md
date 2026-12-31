# ChangeImpact – Code Change Impact Analysis Platform

## 1. Project Overview

ChangeImpact is a MERN stack web application that helps developers understand how changes in source code can affect other parts of a project.

It analyzes source code, identifies dependencies between files, generates dependency graphs, and estimates the potential impact and risk of code changes.

## 2. Objectives

- Analyze source code dependencies.
- Identify files affected by code changes.
- Visualize relationships between source files.
- Estimate the risk of code changes.
- Generate and compare impact analysis reports.

## 3. Key Features

- **User Authentication:** Secure registration and login using JWT authentication.
- **Project Upload:** Upload source code projects as ZIP files.
- **Dependency Analysis:** Identify imports and dependencies between files.
- **Dependency Graph:** Visualize relationships between project files.
- **Impact Analysis:** Find directly and indirectly affected files.
- **Risk Assessment:** Calculate heuristic risk scores for changed files.
- **Analysis Reports:** Save and compare impact analysis results.

## 4. Technologies Used

| Technology | Purpose |
|---|---|
| React.js | Frontend development |
| Node.js | Backend runtime |
| Express.js | Backend API |
| MongoDB | Database |
| JavaScript | Application programming |
| HTML and CSS | User interface |
| Vite | Frontend development and build tool |
| JWT | Authentication |
| AST Parsing | Source code analysis |
| BFS | Dependency impact traversal |

## 5. System Architecture

The application follows a three-layer architecture:

1. **Frontend:** React.js provides the user interface and handles user interactions.
2. **Backend:** Node.js and Express.js handle API requests, authentication, ZIP processing and impact analysis.
3. **Database:** MongoDB stores user information, project details and analysis reports.

## 6. Application Workflow

1. User registers or logs in.
2. User uploads a source code project in ZIP format.
3. Backend extracts and analyzes the source files.
4. Dependencies between files are identified.
5. A dependency graph is generated.
6. User selects a file for impact analysis.
7. The system identifies affected files using graph traversal.
8. A risk score is calculated.
9. Analysis results are saved and can be compared.

## 7. Project Structure

```text

ChangeImpact_/
│
├── client/                 # React frontend
│   ├── src/                # React components and application code
│   ├── public/             # Static assets
│   └── package.json
│
├── server/                 # Node.js and Express backend
│   ├── src/                # Backend source code
│   └── package.json
│
├── screenshots/            # Application screenshots
├── CodeZero_Evidence/      # CodeZero development activities
├── .env.example            # Environment variable template
├── .gitignore
└── README.md
```

## 8. Installation and Setup

### Prerequisites

- Node.js
- npm
- MongoDB
- Visual Studio Code

### Backend Setup

```bash
cd server
npm install
```

Configure the backend environment variables in the server `.env` file.

Start the backend:

```bash
npm start
```

Use the start command defined in your server's `package.json` if it differs.

### Frontend Setup

Open another terminal:

```bash
cd client
npm install
npm run dev
```

Open the frontend in your browser at:

`http://localhost:5173`

Ensure MongoDB is running and the backend environment is configured correctly.

## 9. Testing

Backend tests were executed successfully.

- Test suites passed: 4
- Total tests passed: 44

The frontend production build was also completed successfully using:

```bash
npm run build
```

## 10. Limitations

- Risk scores are heuristic estimates and not guaranteed predictions.
- Dependency analysis depends on supported source file formats and parsing.
- Dynamic imports and runtime-generated dependencies may not always be identified.
- Analysis accuracy depends on the available source code information.

## 11. Future Enhancements

- Support for additional programming languages.
- Improved dependency detection.
- Downloadable analysis reports.
- More advanced risk prediction.
- Integration with GitHub repositories.

## 12. AI-Assisted Development

CodeZero was used during development to assist with:

- Project structure inspection.
- Frontend development review.
- Backend and API investigation.
- Testing and debugging.
- Production build verification.

Development activities and independent verification details are documented in [CodeZero Activities](CodeZero_Evidence/CodeZero_Activities.md).

## 13. Conclusion

ChangeImpact provides a way to understand code dependencies and estimate the possible effects of code modifications. It helps developers make more informed decisions before changing existing source code.
