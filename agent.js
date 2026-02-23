// ═══════════════════════════════════════════════════════════════
// Siyada Voice Agent — ElevenLabs Conversation Manager
// Uses @elevenlabs/client via jsDelivr ESM CDN
// ═══════════════════════════════════════════════════════════════

import { Conversation } from '@elevenlabs/client';

export class SiyadaAgent {
  constructor(agentId, callbacks = {}) {
    this.agentId = agentId;
    this.callbacks = callbacks;
    this.conversation = null;
    this.pollId = null;
    this.status = 'disconnected';
    this.mode = 'listening';
    this._busy = false; // lock to prevent double-click race
  }

  async connect() {
    if (this.conversation || this._busy) return;
    this._busy = true;

    this._updateStatus('connecting');

    try {
      const conversation = await Conversation.startSession({
        agentId: this.agentId,

        // NOTE: overrides (language, firstMessage) must be enabled in
        // ElevenLabs Dashboard → Agent → Security tab.
        // If overrides cause instant disconnect, remove this block.
        // overrides: {
        //   agent: {
        //     language: 'ar',
        //     firstMessage: 'أهلاً وسهلاً! أنا سيادة، المساعد الذكي لشراكة سيادة والنافذة. كيف أقدر أساعدك اليوم؟',
        //   },
        // },

        onConnect: ({ conversationId }) => {
          console.log('[SiyadaAgent] onConnect:', conversationId);
          this._updateStatus('connected');
          this._updateMode('listening');
          this._startPoll();
          this.callbacks.onConnect?.(conversationId);
        },

        onDisconnect: (details) => {
          console.log('[SiyadaAgent] onDisconnect:', details);
          this._stopPoll();
          this.conversation = null;
          this._busy = false;
          this._updateStatus('disconnected');
          this.callbacks.onDisconnect?.(details);
        },

        onMessage: ({ source, message }) => {
          this.callbacks.onMessage?.(source, message);
        },

        onModeChange: ({ mode }) => {
          this._updateMode(mode);
        },

        onError: (message, context) => {
          console.error('[SiyadaAgent] onError:', message, context);
          this.callbacks.onError?.(message);
        },
      });

      // Only store ref after startSession resolves successfully
      this.conversation = conversation;
      this._busy = false;

    } catch (err) {
      console.error('[SiyadaAgent] Connection failed:', err);
      this.conversation = null;
      this._busy = false;
      this._updateStatus('disconnected');

      let msg = 'فشل الاتصال. تأكد من معرّف الوكيل وإذن الميكروفون.';
      if (err.name === 'NotAllowedError') {
        msg = 'يرجى السماح بالوصول للميكروفون لبدء المحادثة.';
      }
      this.callbacks.onError?.(msg);
    }
  }

  async disconnect() {
    if (!this.conversation) return;
    this._stopPoll();
    this._updateStatus('disconnecting');
    const conv = this.conversation;
    this.conversation = null;
    try {
      await conv.endSession();
    } catch (e) {
      console.warn('[SiyadaAgent] Disconnect error:', e);
    }
    this._busy = false;
    this._updateStatus('disconnected');
  }

  async toggle() {
    if (this._busy) return;
    if (this.status === 'disconnected') {
      await this.connect();
    } else if (this.status === 'connected') {
      await this.disconnect();
    }
  }

  destroy() {
    this._stopPoll();
    if (this.conversation) {
      const conv = this.conversation;
      this.conversation = null;
      conv.endSession().catch(() => {});
    }
    this._busy = false;
    this._updateStatus('disconnected');
  }

  // ── Audio frequency polling (60fps) ────────────────────────
  _startPoll() {
    if (this.pollId) return;

    const poll = () => {
      if (!this.conversation) return;

      let outputFreq = null;
      let inputFreq = null;

      try {
        outputFreq = this.conversation.getOutputByteFrequencyData();
      } catch (e) { /* not ready yet */ }

      try {
        inputFreq = this.conversation.getInputByteFrequencyData();
      } catch (e) { /* not ready yet */ }

      this.callbacks.onAudioData?.(outputFreq, inputFreq);
      this.pollId = requestAnimationFrame(poll);
    };

    this.pollId = requestAnimationFrame(poll);
  }

  _stopPoll() {
    if (this.pollId) {
      cancelAnimationFrame(this.pollId);
      this.pollId = null;
    }
    this.callbacks.onAudioData?.(null, null);
  }

  _updateStatus(status) {
    if (this.status === status) return;
    this.status = status;
    this.callbacks.onStatusChange?.(status);
  }

  _updateMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.callbacks.onModeChange?.(mode);
  }
}
