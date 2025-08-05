## Prompt Engineering

### Question Generation (`/lib/llm/prompts/question.js`)
Enhanced to support:
- Multiple question types (factual, analytical, application, evaluation, synthesis, hypothetical)
- Adjustable difficulty levels (beginner, intermediate, advanced)
- Customizable question styles and formats
- Domain-specific question generation

### Answer Generation (`/lib/llm/prompts/answer.js`)
Improved to provide:
- More comprehensive and detailed answers
- Better structure with key points
- Consistent formatting
- Support for different answer styles (concise, detailed, technical, etc.)

### Label Generation (`/lib/llm/prompts/label.js`)
- Generates hierarchical domain labels
- Supports custom label generation rules
- Handles label revision and updates


<!-- # Enhanced Feedback System Implementation

## Overview
This document details the comprehensive feedback system implemented in the Easy DataSet project, including all prompt modifications, architectural changes, and implementation details.

## Table of Contents
1. [Core Components](#core-components)
2. [Prompt Engineering](#prompt-engineering)
3. [API Endpoints](#api-endpoints)
4. [Database Schema](#database-schema)
5. [Implementation Details](#implementation-details)
6. [Getting Started](#getting-started)
7. [Troubleshooting](#troubleshooting)

## Core Components

### 1. Feedback Service (`/lib/services/feedback`)
- Handles CRUD operations for user feedback
- Implements sentiment analysis and feedback categorization
- Manages feedback storage and retrieval

### 2. Feedback Analyzer (`/lib/services/feedbackAnalyzer.js`)
- Performs text analysis on feedback
- Implements sentiment analysis using keyword matching
- Extracts key insights and patterns
- Generates actionable items

### 3. Feedback Loop (`/lib/services/feedbackLoop.js`)
- Periodically analyzes feedback
- Updates system behavior based on feedback patterns
- Implements continuous improvement mechanisms

### 4. UI Components
- `FeedbackForm.jsx`: User interface for submitting feedback
- `FeedbackAnalytics.jsx`: Dashboard for viewing feedback metrics -->

<!-- 
## API Endpoints

### 1. Feedback Submission
- `POST /api/feedback` - Submit new feedback
- `GET /api/feedback` - Retrieve feedback with filters

### 2. Feedback Analysis
- `GET /api/feedback/analysis` - Get analysis of feedback
- `POST /api/feedback/analysis` - Trigger manual analysis

### 3. Authentication
- `POST /api/auth/[...nextauth]` - Handle authentication

## Database Schema

### Feedback Table
```sql
model Feedback {
  id          String   @id @default(uuid())
  userId      String
  type        String   // QUESTION, ANSWER, DATASET
  referenceId String   // ID of the referenced item
  rating      Int      // 1-5
  sentiment   String   // positive, neutral, negative
  comment     String?
  metadata    Json?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}
```

## Implementation Details

### 1. Sentiment Analysis
- Uses keyword-based analysis
- Supports multiple languages
- Customizable sentiment thresholds

### 2. Feedback Processing
- Asynchronous processing of feedback
- Batch processing for large volumes
- Error handling and retries

### 3. Security
- Authentication required for all endpoints
- Rate limiting implemented
- Input validation and sanitization

## Getting Started

### Prerequisites
- Node.js 16+
- npm or yarn
- PostgreSQL

### Installation
1. Install dependencies:
   ```bash
   npm install
   ```

2. Set up environment variables:
   ```env
   DATABASE_URL=postgresql://user:password@localhost:5432/dbname
   NEXTAUTH_SECRET=your-secret-here
   NEXTAUTH_URL=http://localhost:3000
   ```

3. Run migrations:
   ```bash
   npx prisma migrate dev
   ```

4. Start the development server:
   ```bash
   npm run dev
   ```

## Troubleshooting

### Common Issues
1. **Port Already in Use**
   - Find and terminate the process using the port:
     ```bash
     netstat -ano | findstr :3000
     taskkill /F /PID <PID>
     ```

2. **Database Connection Issues**
   - Verify `DATABASE_URL` in `.env`
   - Ensure PostgreSQL is running
   - Run `npx prisma generate` if schema changed

3. **Authentication Problems**
   - Check `NEXTAUTH_SECRET` is set
   - Verify callback URLs in authentication provider

## Future Enhancements
1. Implement more sophisticated NLP for feedback analysis
2. Add real-time feedback processing
3. Enhance visualization of feedback analytics
4. Support for more authentication providers
5. Automated testing for feedback system

## License
[Specify your license here] -->
