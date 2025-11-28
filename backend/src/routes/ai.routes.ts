import { Router, Request, Response } from 'express';
import { AIAgentService } from '../services/ai-agent.service';
import { z } from 'zod';
import logger from '../utils/logger';

const router = Router();

// Store conversation sessions (in production, use Redis or similar)
const conversationSessions = new Map<string, any[]>();

const chatSchema = z.object({
  sessionId: z.string().optional(),
  message: z.string().min(1),
  systemPrompt: z.string().optional(),
});

router.post('/chat', async (req: Request, res: Response) => {
  try {
    const { sessionId, message, systemPrompt } = chatSchema.parse(req.body);
    
    // Get or create session
    const id = sessionId || `session-${Date.now()}`;
    const messages = conversationSessions.get(id) || [];
    
    // Add user message
    messages.push({
      role: 'user',
      content: message,
    });
    
    // Process with AI
    const result = await AIAgentService.processConversation(messages, systemPrompt);
    
    // Update session
    conversationSessions.set(id, result.updatedMessages);
    
    // Clean up old sessions (keep last 100)
    if (conversationSessions.size > 100) {
      const firstKey = conversationSessions.keys().next().value;
      if (firstKey !== undefined) {
        conversationSessions.delete(firstKey);
      }
    }
    
    res.json({
      sessionId: id,
      response: result.response,
      toolCalls: result.toolCalls,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }
    logger.error('Error in POST /api/ai/chat', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/session/:sessionId', async (req: Request, res: Response) => {
  try {
    const { sessionId } = req.params;
    conversationSessions.delete(sessionId);
    res.json({ success: true });
  } catch (error) {
    logger.error('Error in DELETE /api/ai/session/:sessionId', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/session/:sessionId', async (req: Request, res: Response) => {
  try {
    const { sessionId } = req.params;
    const messages = conversationSessions.get(sessionId) || [];
    res.json({ messages });
  } catch (error) {
    logger.error('Error in GET /api/ai/session/:sessionId', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
