Usage Tracking Service
A scalable microservice for tracking feature usage across different quota types - consumable resources with time-based resets and slot-based static allocations.

📋 Table of Contents
Architecture Overview

Database Schema

Setup Instructions

API Documentation

Scalability Strategy

Quota Types Implementation

Design Decisions & Trade-offs

🏗 Architecture Overview
System Architecture
text
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   React Frontend │───▶│  Node.js Backend  │───▶│   MongoDB       │
│                 │    │                  │    │                 │
│ - Feature Mgmt  │    │ - Express.js     │    │ - Features      │
│ - Usage Testing │    │ - Redis Cache    │    │ - Usage Records │
│ - Dashboard     │    │ - Quota Service  │    │ - Slot Allocs   │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                              │
                              ▼
                       ┌─────────────────┐
                       │   Redis Cache   │
                       │                 │
                       │ - Hot Data      │
                       │ - Rate Limiting │
                       └─────────────────┘
Component Diagram
text
Client Request
     │
     ▼
┌─────────────┐
│   API Gateway   │───▶ Authentication & Validation
└─────────────┘
     │
     ▼
┌─────────────┐
│  Controller   │───▶ Business Logic Routing
└─────────────┘
     │
     ▼
┌─────────────┐    ┌─────────────┐
│   Service    │◄──▶│   Cache     │
└─────────────┘    └─────────────┘
     │
     ▼
┌─────────────┐
│  Data Access  │───▶ Database Operations
└─────────────┘
     │
     ▼
┌─────────────┐
│  Database    │───▶ MongoDB + Indexes
└─────────────┘
🗄 Database Schema
Features Collection
javascript
{
  _id: ObjectId,
  featureKey: String,        // Unique identifier (e.g., "chat_tokens")
  quotaType: String,         // "consumable" or "slot_based"
  limit: Number,             // Maximum allowed amount
  resetPeriod: String,       // "daily", "weekly", "monthly" (for consumable)
  description: String,       // Human-readable description
  createdAt: Date,
  updatedAt: Date
}
Usage Collection
javascript
{
  _id: ObjectId,
  userId: String,            // User identifier
  featureKey: String,        // Reference to feature
  periodKey: String,         // "daily-2024-1-15", "static", etc.
  currentUsage: Number,      // Current consumption amount
  allocatedSlots: [String],  // Array of active slot IDs
  lastReset: Date,           // When usage was last reset
  nextReset: Date,           // When usage will reset next
  createdAt: Date,
  updatedAt: Date
}
UsageRecords Collection
javascript
{
  _id: ObjectId,
  userId: String,
  featureKey: String,
  amount: Number,            // Positive or negative amount
  type: String,              // "consumption", "allocation", "deallocation"
  slotId: String,            // For slot operations
  metadata: Object,          // Additional context
  createdAt: Date
}
Indexes for Performance
javascript
// Features
db.features.createIndex({ "featureKey": 1 }, { unique: true })

// Usage  
db.usage.createIndex({ 
  "userId": 1, 
  "featureKey": 1, 
  "periodKey": 1 
}, { unique: true })

db.usage.createIndex({ "nextReset": 1 })
db.usage.createIndex({ "userId": 1, "featureKey": 1 })

// UsageRecords
db.usagerecords.createIndex({ 
  "userId": 1, 
  "featureKey": 1, 
  "createdAt": -1 
})

db.usagerecords.createIndex({ "createdAt": -1 })
db.usagerecords.createIndex({ "userId": 1 })
🚀 Setup Instructions
Prerequisites
Node.js 18+

MongoDB 5.0+

Redis 6.0+ (optional)

Backend Setup
bash
# Clone repository
git clone https://github.com/your-username/usage-tracking-service
cd usage-tracking-service/backend

# Install dependencies
npm install

# Environment configuration
cp .env.example .env
# Edit .env with your settings

# Start MongoDB (if local)
mongod

# Start Redis (optional)
redis-server

# Run the application
npm run dev

# Or for production
npm start
Frontend Setup
bash
cd ../frontend

# Install dependencies
npm install

# Environment configuration
cp .env.example .env
# Set REACT_APP_API_URL=http://localhost:3000/api

# Start development server
npm start

# Build for production
npm run build
Environment Variables
env
# Backend (.env)
PORT=3000
NODE_ENV=development
MONGODB_URI=mongodb://localhost:27017/usage_tracking
REDIS_URL=redis://localhost:6379

# Frontend (.env)
REACT_APP_API_URL=http://localhost:3000/api
Docker Deployment
bash
# Using Docker Compose
docker-compose up -d

# Or build individually
docker build -t usage-tracking-backend ./backend
docker build -t usage-tracking-frontend ./frontend
📚 API Documentation
Base URL
text
http://localhost:3000/api
Feature Management
Create Feature
POST /features

json
// Request
{
  "featureKey": "chat_tokens",
  "quotaType": "consumable",
  "limit": 10000,
  "resetPeriod": "daily",
  "description": "Chat tokens per day"
}

// Response
{
  "success": true,
  "feature": {
    "featureKey": "chat_tokens",
    "quotaType": "consumable",
    "limit": 10000,
    "resetPeriod": "daily",
    "description": "Chat tokens per day"
  }
}
Get All Features
GET /features

json
// Response
{
  "success": true,
  "features": [
    {
      "featureKey": "chat_tokens",
      "quotaType": "consumable",
      "limit": 10000,
      "resetPeriod": "daily"
    },
    {
      "featureKey": "integrations", 
      "quotaType": "slot_based",
      "limit": 5
    }
  ]
}
Usage Operations
Check Usage Eligibility
POST /usage/check

json
// Request
{
  "userId": "user123",
  "featureKey": "chat_tokens", 
  "requestedAmount": 150
}

// Response
{
  "allowed": true,
  "remaining": 8500,
  "limit": 10000,
  "resetsAt": "2025-10-23T00:00:00Z"
}
Record Usage
POST /usage/record

json
// Request
{
  "userId": "user123",
  "featureKey": "chat_tokens",
  "amount": 150,
  "metadata": {
    "requestId": "req_xyz",
    "model": "gpt-4"
  }
}

// Response
{
  "success": true,
  "currentUsage": 1650,
  "remaining": 8350,
  "limit": 10000
}
Allocate Slot
POST /usage/allocate-slot

json
// Request
{
  "userId": "user123",
  "featureKey": "integrations",
  "slotId": "slack_workspace_abc",
  "metadata": {
    "workspace": "Acme Corp"
  }
}

// Response
{
  "success": true,
  "currentUsage": 1,
  "remaining": 4,
  "limit": 5,
  "allocatedSlots": ["slack_workspace_abc"]
}
Deallocate Slot
POST /usage/deallocate-slot

json
// Request
{
  "userId": "user123",
  "featureKey": "integrations",
  "slotId": "slack_workspace_abc"
}

// Response
{
  "success": true,
  "currentUsage": 0,
  "remaining": 5,
  "limit": 5,
  "allocatedSlots": []
}
Get User Usage
GET /usage/{userId}?featureKey={featureKey}

json
// Response
{
  "userId": "user123",
  "featureKey": "chat_tokens",
  "currentUsage": 1650,
  "limit": 10000,
  "remaining": 8350,
  "resetsAt": "2025-10-23T00:00:00Z"
}
Get All User Usage
GET /usage/{userId}/all

json
// Response
{
  "userId": "user123",
  "usage": [
    {
      "featureKey": "chat_tokens",
      "currentUsage": 1650,
      "limit": 10000,
      "remaining": 8350,
      "resetsAt": "2025-10-23T00:00:00Z"
    },
    {
      "featureKey": "integrations",
      "currentUsage": 2,
      "limit": 5,
      "remaining": 3,
      "allocatedSlots": ["slack_abc", "discord_xyz"]
    }
  ]
}
🚀 Scalability Strategy
1. Caching Layer (Redis)
Hot Data Caching: Usage data cached for 60 seconds

Cache Invalidation: Automatic invalidation on usage updates

Graceful Fallback: Database operations when Redis unavailable

Connection Pooling: Optimized Redis client configuration

2. Database Optimization
Strategic Indexing: Compound indexes on frequent query patterns

Connection Pooling: MongoDB connection reuse

Read Preference: Secondary reads for analytics

Bulk Operations: Batch writes for usage records

3. Stateless Design
Horizontal Scaling: Multiple instances behind load balancer

Session Independence: No server-side session state

API-First: RESTful endpoints for easy scaling

4. Performance Targets
Check Usage: < 50ms (cached), < 100ms (uncached)

Record Usage: < 100ms

Throughput: 1000+ requests/second per instance

5. Monitoring & Metrics
javascript
// Key metrics to monitor
- Request latency by endpoint
- Cache hit/miss ratios
- Database connection pool usage
- Error rates by type
- Concurrent user count
🔄 Quota Types Implementation
Consumable Quotas (Time-based)
javascript
// Key characteristics
- Tracks cumulative usage over time periods
- Auto-resets at period boundaries
- Supports daily, weekly, monthly resets
- Example: 10,000 tokens per day

// Implementation
class ConsumableQuota {
  calculateUsage(userId, featureKey) {
    // Sum usage records within current period
    // Check against feature limit
    // Return remaining quota
  }
  
  recordUsage(userId, featureKey, amount) {
    // Create usage record
    // Update current usage counter
    // Invalidate cache
  }
}
Slot-based Quotas (Static)
javascript
// Key characteristics  
- Fixed number of allocations
- No automatic reset
- Manual allocation/deallocation
- Example: 5 active integrations

// Implementation
class SlotBasedQuota {
  allocateSlot(userId, featureKey, slotId) {
    // Check available slots
    // Validate slot not already allocated
    // Add to allocated slots array
  }
  
  deallocateSlot(userId, featureKey, slotId) {
    // Find and remove slot from allocations
    // Update usage counters
  }
}
Period Key Generation
javascript
// Daily: "daily-2024-1-15"
// Weekly: "weekly-2024-1-14" (week starting Sunday)
// Monthly: "monthly-2024-1"
// Static: "static" (for slot-based)

generatePeriodKey(feature, date) {
  if (feature.quotaType !== 'consumable') return 'static';
  
  switch (feature.resetPeriod) {
    case 'daily': 
      return `daily-${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    case 'weekly':
      // Calculate week start date
      return `weekly-${year}-${month}-${weekStartDate}`;
    case 'monthly':
      return `monthly-${date.getFullYear()}-${date.getMonth()}`;
  }
}
🎯 Design Decisions & Trade-offs
1. Separate Usage Collection vs Real-time Aggregation
Decision: Maintain separate Usage collection for current state
Trade-off:

✅ Faster reads (no aggregation needed)

✅ Consistent performance

❌ Additional storage

❌ Potential data duplication

2. Redis Caching Strategy
Decision: Cache entire usage objects with TTL
Trade-off:

✅ Fast access to hot data

✅ Reduced database load

❌ Cache invalidation complexity

❌ Memory usage

3. Slot-based vs Consumable Implementation
Decision: Separate logic paths for each quota type
Trade-off:

✅ Clear separation of concerns

✅ Optimized performance per type

❌ Code duplication in some areas

❌ More complex service logic

4. API Design
Decision: RESTful endpoints with consistent error handling
Trade-off:

✅ Standardized interface

✅ Easy client integration

❌ More endpoints than GraphQL

❌ Over-fetching in some cases

5. Database Schema
Decision: Denormalized usage tracking for performance
Trade-off:

✅ Fast quota checks

✅ Simplified queries

❌ Data redundancy

❌ Update complexity

6. Error Handling
Decision: Comprehensive error handling with user-friendly messages
Trade-off:

✅ Better user experience

✅ Easier debugging

❌ More code complexity

❌ Performance overhead

7. Scalability Approach
Decision: Implement multiple scalability strategies
Trade-off:

✅ Production-ready architecture

✅ Handles high load scenarios

❌ Development complexity

❌ Resource overhead for small scale

🏆 Conclusion
This Usage Tracking Service provides a robust, scalable solution for managing feature quotas across different consumption patterns. The architecture supports high-throughput scenarios while maintaining low latency for critical operations like quota checking.

The service demonstrates modern microservice design patterns with proper separation of concerns, comprehensive testing, and production-ready deployment configurations.