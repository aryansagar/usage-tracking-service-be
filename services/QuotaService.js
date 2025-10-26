const Feature = require('../models/Feature');
const Usage = require('../models/Usage');
const UsageRecord = require('../models/UsageRecord');

class QuotaService {
  constructor() {
    this.redisClient = null;
    this.redisErrorLogged = false;
    this.initRedis();
  }

  async initRedis() {
    try {
      const redis = require('redis');
      this.redisClient = redis.createClient({
        url: process.env.REDIS_URL || 'redis://localhost:6379'
      });
      
      this.redisClient.on('error', (err) => {
        console.log('Redis connection failed - using database only');
        this.redisClient = null;
      });
      
      await this.redisClient.connect();
      console.log('Redis connected successfully');
    } catch (error) {
      console.log('Redis not available, using database only');
      this.redisClient = null;
    }
  }

  generatePeriodKey(feature, date = new Date()) {
    if (feature.quotaType !== 'consumable') {
      return 'static';
    }

    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + 1;
    const day = date.getUTCDate();

    switch (feature.resetPeriod) {
      case 'daily':
        return `daily-${year}-${month}-${day}`;
      case 'weekly':
        const firstDayOfWeek = new Date(date);
        firstDayOfWeek.setUTCDate(day - date.getUTCDay());
        return `weekly-${year}-${firstDayOfWeek.getUTCMonth() + 1}-${firstDayOfWeek.getUTCDate()}`;
      case 'monthly':
        return `monthly-${year}-${month}`;
      default:
        return 'static';
    }
  }

  calculateNextReset(feature, date = new Date()) {
    if (feature.quotaType !== 'consumable') {
      return null;
    }
  
    const now = new Date(date);
    
    switch (feature.resetPeriod) {
      case 'daily':
        return new Date(now.getTime() + (24 * 60 * 60 * 1000));
      case 'weekly':
        return new Date(now.getTime() + (7 * 24 * 60 * 60 * 1000));
      case 'monthly':
        return new Date(now.getTime() + (30 * 24 * 60 * 60 * 1000));
      default:
        return null;
    }
  }

  async getOrCreateUsage(userId, featureKey) {
    const feature = await Feature.findOne({ featureKey });
    if (!feature) {
      throw new Error(`Feature ${featureKey} not found`);
    }

    const periodKey = this.generatePeriodKey(feature);
    
    // Try cache first if Redis is available
    if (this.redisClient) {
      try {
        const cached = await this.redisClient.get(`usage:${userId}:${featureKey}:${periodKey}`);
        if (cached) {
          const parsedCache = JSON.parse(cached);
          if (parsedCache && parsedCache.userId && parsedCache.featureKey) {
            // Convert plain object back to Mongoose document using hydrate
            const usageDoc = Usage.hydrate(parsedCache);
            console.log('✅ Retrieved from cache and hydrated');
            return { usage: usageDoc, feature };
          }
        }
      } catch (cacheError) {
        console.log('Cache read error, using database');
      }
    }

    let usage = await Usage.findOne({
      userId,
      featureKey,
      periodKey
    });

    if (!usage) {
      const nextReset = feature.quotaType === 'consumable' 
        ? this.calculateNextReset(feature) 
        : null;

      usage = new Usage({
        userId,
        featureKey,
        periodKey,
        currentUsage: 0,
        allocatedSlots: [],
        lastReset: new Date(),
        nextReset
      });
      await usage.save();
      console.log('🆕 Created new usage record');
    } else if (feature.quotaType === 'consumable' && usage.nextReset && new Date() > new Date(usage.nextReset)) {
      // Reset usage if period has passed
      usage.currentUsage = 0;
      usage.allocatedSlots = [];
      usage.lastReset = new Date();
      usage.nextReset = this.calculateNextReset(feature);
      usage.periodKey = this.generatePeriodKey(feature);
      await usage.save();
      console.log('🔄 Reset usage for new period');
    }

    // Cache the usage data - convert to plain object first
    if (this.redisClient) {
      try {
        // Convert Mongoose document to plain object for caching
        const usagePlainObject = usage.toObject ? usage.toObject() : {
          _id: usage._id,
          userId: usage.userId,
          featureKey: usage.featureKey,
          periodKey: usage.periodKey,
          currentUsage: usage.currentUsage,
          allocatedSlots: usage.allocatedSlots,
          lastReset: usage.lastReset,
          nextReset: usage.nextReset,
          createdAt: usage.createdAt,
          updatedAt: usage.updatedAt
        };
        
        await this.redisClient.setEx(
          `usage:${userId}:${featureKey}:${periodKey}`, 
          60,
          JSON.stringify(usagePlainObject)
        );
        console.log('💾 Cached usage data');
      } catch (cacheError) {
        console.log('Cache write error');
      }
    }

    return { usage, feature };
  }

  async invalidateCache(userId, featureKey) {
    if (!this.redisClient) return;
    
    try {
      const feature = await Feature.findOne({ featureKey });
      if (feature) {
        const periodKey = this.generatePeriodKey(feature);
        await this.redisClient.del(`usage:${userId}:${featureKey}:${periodKey}`);
        console.log('🗑️ Invalidated cache');
      }
    } catch (error) {
      console.log('Cache invalidation error');
    }
  }

  async checkUsage(userId, featureKey, requestedAmount = 1) {
    const { usage, feature } = await this.getOrCreateUsage(userId, featureKey);
    
    let currentUsage, remaining, allowed;

    if (feature.quotaType === 'consumable') {
      currentUsage = usage.currentUsage;
      remaining = Math.max(0, feature.limit - currentUsage);
      allowed = remaining >= requestedAmount;
    } else {
      currentUsage = usage.allocatedSlots.length;
      remaining = Math.max(0, feature.limit - currentUsage);
      allowed = remaining >= requestedAmount;
    }

    return {
      allowed,
      remaining,
      limit: feature.limit,
      resetsAt: usage.nextReset,
      currentUsage
    };
  }

  async recordUsage(userId, featureKey, amount, metadata = {}) {
    const { usage, feature } = await this.getOrCreateUsage(userId, featureKey);
    
    if (feature.quotaType !== 'consumable') {
      throw new Error('Use allocateSlot/deallocateSlot for slot_based features');
    }

    const newUsage = usage.currentUsage + amount;
    if (newUsage > feature.limit) {
      throw new Error(`Quota exceeded for feature ${featureKey}. Current: ${usage.currentUsage}, Requested: ${amount}, Limit: ${feature.limit}`);
    }

    console.log('📝 Recording usage - before save:', {
      currentUsage: usage.currentUsage,
      amount,
      newUsage
    });

    usage.currentUsage = newUsage;
    await usage.save();

    console.log('✅ Usage recorded successfully');

    // Record the usage event
    const usageRecord = new UsageRecord({
      userId,
      featureKey,
      amount,
      type: 'consumption',
      metadata
    });
    await usageRecord.save();

    // Invalidate cache
    await this.invalidateCache(userId, featureKey);

    return {
      success: true,
      currentUsage: usage.currentUsage,
      remaining: feature.limit - usage.currentUsage,
      limit: feature.limit
    };
  }

  async allocateSlot(userId, featureKey, slotId, metadata = {}) {
    const { usage, feature } = await this.getOrCreateUsage(userId, featureKey);
    
    if (feature.quotaType !== 'slot_based') {
      throw new Error('allocateSlot is only for slot_based features');
    }

    if (usage.allocatedSlots.includes(slotId)) {
      throw new Error(`Slot ${slotId} is already allocated`);
    }

    if (usage.allocatedSlots.length >= feature.limit) {
      throw new Error(`No available slots for feature ${featureKey}. Limit: ${feature.limit}, Used: ${usage.allocatedSlots.length}`);
    }

    usage.allocatedSlots.push(slotId);
    await usage.save();

    // Record the allocation event
    const usageRecord = new UsageRecord({
      userId,
      featureKey,
      amount: 1,
      type: 'allocation',
      slotId,
      metadata
    });
    await usageRecord.save();

    // Invalidate cache
    await this.invalidateCache(userId, featureKey);

    return {
      success: true,
      currentUsage: usage.allocatedSlots.length,
      remaining: feature.limit - usage.allocatedSlots.length,
      limit: feature.limit,
      allocatedSlots: usage.allocatedSlots
    };
  }

  async deallocateSlot(userId, featureKey, slotId, metadata = {}) {
    const { usage, feature } = await this.getOrCreateUsage(userId, featureKey);
    
    if (feature.quotaType !== 'slot_based') {
      throw new Error('deallocateSlot is only for slot_based features');
    }

    const slotIndex = usage.allocatedSlots.indexOf(slotId);
    if (slotIndex === -1) {
      throw new Error(`Slot ${slotId} not found`);
    }

    usage.allocatedSlots.splice(slotIndex, 1);
    await usage.save();

    // Record the deallocation event
    const usageRecord = new UsageRecord({
      userId,
      featureKey,
      amount: 1,
      type: 'deallocation',
      slotId,
      metadata
    });
    await usageRecord.save();

    // Invalidate cache
    await this.invalidateCache(userId, featureKey);

    return {
      success: true,
      currentUsage: usage.allocatedSlots.length,
      remaining: feature.limit - usage.allocatedSlots.length,
      limit: feature.limit,
      allocatedSlots: usage.allocatedSlots
    };
  }

  async getUserUsage(userId, featureKey) {
    const { usage, feature } = await this.getOrCreateUsage(userId, featureKey);
    
    const currentUsage = feature.quotaType === 'consumable' 
      ? usage.currentUsage 
      : usage.allocatedSlots.length;

    return {
      userId,
      featureKey,
      currentUsage,
      limit: feature.limit,
      remaining: Math.max(0, feature.limit - currentUsage),
      resetsAt: usage.nextReset,
      allocatedSlots: feature.quotaType === 'slot_based' ? usage.allocatedSlots : undefined
    };
  }
}

module.exports = new QuotaService();