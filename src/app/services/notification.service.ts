import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  get supported(): boolean {
    return 'Notification' in window;
  }

  get permission(): NotificationPermission {
    return this.supported ? Notification.permission : 'denied';
  }

  async requestPermission(): Promise<NotificationPermission> {
    if (!this.supported) {
      return 'denied';
    }

    return Notification.requestPermission();
  }

  notify(title: string, body: string, url?: string): void {
    if (!this.supported || Notification.permission !== 'granted') {
      return;
    }

    const notification = new Notification(title, {
      body,
      icon: '/favicon.ico',
      tag: url ?? title
    });

    if (url) {
      notification.onclick = () => {
        window.focus();
        window.open(url, '_blank', 'noopener,noreferrer');
        notification.close();
      };
    }
  }
}
