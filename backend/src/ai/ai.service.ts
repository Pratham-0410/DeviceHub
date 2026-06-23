import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class AiService {
  constructor(private prisma: PrismaService) {}

  async generateInsights(deviceId: string, userId: string): Promise<string[]> {
    const device = await this.prisma.device.findFirst({
      where: { id: deviceId, userId },
      include: {
        metrics: {
          orderBy: { timestamp: 'desc' },
          take: 10,
        },
        events: {
          orderBy: { timestamp: 'desc' },
          take: 5,
        },
      },
    });

    if (!device) {
      return ['Device not found.'];
    }

    const latest = device.metrics[0];
    if (!latest) {
      return ['No metric logs recorded yet. Stream metrics to receive AI diagnostics.'];
    }

    // Build metric stats
    const avgCpu = device.metrics.reduce((acc, m) => acc + m.cpuUsage, 0) / device.metrics.length;
    const avgTemp = device.metrics.reduce((acc, m) => acc + m.temperature, 0) / device.metrics.length;
    const currentStoragePercent = (latest.storageUsage / latest.storageTotal) * 100;
    const currentRamPercent = (latest.ramUsage / latest.ramTotal) * 100;

    // Construct prompt for Ollama
    const prompt = `
You are DeviceHub Intelligence, an expert device system analyst. Analyze the following device log snapshot and provide 3 short, actionable bullet points about hardware health, capacity, or performance issues.
    
Device Info:
- Name: ${device.name} (${device.manufacturer} ${device.model})
- OS: ${device.os} (version: ${device.osVersion})
    
Latest Snapshot:
- Battery: ${latest.batteryPercentage}% (Health: ${latest.batteryHealth}%, Charging: ${latest.isCharging}, Temp: ${latest.temperature}°C)
- CPU Usage: ${latest.cpuUsage}% (Average CPU: ${avgCpu.toFixed(1)}%)
- RAM Usage: ${latest.ramUsage}MB / ${latest.ramTotal}MB (${currentRamPercent.toFixed(1)}% used)
- Storage Usage: ${latest.storageUsage}GB / ${latest.storageTotal}GB (${currentStoragePercent.toFixed(1)}% used)
- Network: ${latest.networkStatus}
    
Recent Alerts:
${device.events.map(e => `- [${e.type}] ${e.title}: ${e.description}`).join('\n')}

Format your response ONLY as 3 bullet points, each on a new line starting with "- ". Do not output any introduction, headers, or concluding text. Be concise, direct, and professional.
`;

    try {
      // Call Ollama local endpoint
      const response = await fetch('http://127.0.0.1:11434/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'qwen2.5:3b',
          prompt: prompt,
          stream: false,
          options: {
            temperature: 0.3,
            num_predict: 150,
          },
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const text: string = data.response || '';
        const lines = text
          .split('\n')
          .map(line => line.trim())
          .filter(line => line.startsWith('-'))
          .map(line => line.replace(/^-\s*/, ''));

        if (lines.length > 0) {
          return lines;
        }
      }
    } catch (error) {
      console.log('Ollama is offline or model not loaded. Falling back to heuristic engine.');
    }

    // Heuristic Fallback Engine
    return this.generateHeuristicInsights(device.name, latest, avgCpu, avgTemp, currentStoragePercent, currentRamPercent);
  }

  private generateHeuristicInsights(
    deviceName: string,
    latest: any,
    avgCpu: number,
    avgTemp: number,
    storagePercent: number,
    ramPercent: number,
  ): string[] {
    const insights: string[] = [];

    // Battery Insight
    if (latest.batteryHealth < 80) {
      insights.push(
        `Battery health has declined to ${latest.batteryHealth}%. Plan a battery replacement for ${deviceName} to restore performance.`,
      );
    } else if (latest.batteryPercentage < 20 && !latest.isCharging) {
      insights.push(
        `Battery level is critical (${latest.batteryPercentage}%). Connect the charger immediately to avoid abrupt shutdown.`,
      );
    } else if (latest.isCharging && latest.temperature > 38) {
      insights.push(
        `Device is heating up (${latest.temperature}°C) while fast charging. Avoid heavy processing during charge cycles.`,
      );
    } else {
      insights.push(`Battery operations are normal. Current charge is ${latest.batteryPercentage}% with a health index of ${latest.batteryHealth}%.`);
    }

    // Performance / CPU Insight
    if (avgCpu > 75) {
      insights.push(
        `CPU is under high utilization (average ${avgCpu.toFixed(1)}%). Consider closing background apps to prevent thermal throttling.`,
      );
    } else if (ramPercent > 85) {
      insights.push(
        `System memory is highly utilized (${ramPercent.toFixed(1)}% used). Close memory-heavy browsers or apps on ${deviceName}.`,
      );
    } else {
      insights.push(`System processing load is healthy. CPU and RAM allocations are operating well within normal parameters.`);
    }

    // Capacity / Storage Insight
    if (storagePercent > 90) {
      insights.push(
        `Storage capacity is highly critical (${storagePercent.toFixed(1)}% full). Free up space on ${deviceName} by purging cached files or media.`,
      );
    } else if (storagePercent > 75) {
      insights.push(
        `Storage space is accumulating (${storagePercent.toFixed(1)}% full). Plan a cleanup soon to avoid cache overflow.`,
      );
    } else {
      insights.push(`Storage partition is healthy. There is ample disk space available for software updates and caching.`);
    }

    return insights;
  }
}
