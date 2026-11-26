import { NextRequest } from 'next/server';
import { getPuffyRoom, subscribeToPuffyRoom } from '@/lib/puffyRoomStore';
import { publicQuizRoom } from "@/lib/room-public-view";

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ pin: string }> }
) {
  const { pin } = await params;
  const encoder = new TextEncoder();

  let unsubscribe: (() => void) | null = null;
  let keepAliveInterval: NodeJS.Timeout | null = null;

  const stream = new ReadableStream({
    start(controller) {
      try {
        const existing = getPuffyRoom(pin);
        if (existing) {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'room:state', pin, room: publicQuizRoom(existing) })}\n\n`)
          );
        } else {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'CONNECTED', roomPin: pin })}\n\n`)
          );
        }
      } catch {
        // Safe controller write
      }

      // Keep-alive heartbeat ทุก 15 วินาที
      keepAliveInterval = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': ping\n\n'));
        } catch {
          if (keepAliveInterval) clearInterval(keepAliveInterval);
          unsubscribe?.();
        }
      }, 15000);

      unsubscribe = subscribeToPuffyRoom(pin, (data: string) => {
        try {
          controller.enqueue(encoder.encode(data));
        } catch {
          if (keepAliveInterval) clearInterval(keepAliveInterval);
          unsubscribe?.();
        }
      });
    },
    cancel() {
      if (keepAliveInterval) {
        clearInterval(keepAliveInterval);
        keepAliveInterval = null;
      }
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    }
  });
}
