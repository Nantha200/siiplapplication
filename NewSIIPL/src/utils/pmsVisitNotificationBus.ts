import { publicCache } from './cache';

type VisitNotificationListener = () => void;

export interface VisitConfirmationDetails {
  bookingId: string | number;
  propertyTitle?: string;
  customerName?: string;
  customerId?: string | number;
  confirmedDate?: string;
  confirmedTime?: string;
}

export interface VisitCompletionDetails {
  bookingId: string | number;
  propertyTitle?: string;
  customerName?: string;
  customerId?: string | number;
}

class PmsVisitNotificationBus {
  private listeners = new Set<VisitNotificationListener>();

  public notifyVisitBookingCreated(_booking?: unknown): void {
    // Invalidate dashboard caches so next fetch gets the latest data from the backend
    publicCache.delete('admin_dashboard_data');
    publicCache.delete('staff_dashboard_data');

    this.emit();
  }

  public notifyVisitConfirmed(_details?: VisitConfirmationDetails): void {
    publicCache.delete('admin_dashboard_data');
    publicCache.delete('staff_dashboard_data');

    this.emit();
  }

  public notifyVisitCompleted(_details?: VisitCompletionDetails): void {
    publicCache.delete('admin_dashboard_data');
    publicCache.delete('staff_dashboard_data');

    this.emit();
  }

  public notifyVisitFeedbackSubmitted(_bookingId?: unknown, _feedback?: unknown): void {
    publicCache.delete('admin_dashboard_data');
    publicCache.delete('staff_dashboard_data');

    this.emit();
  }

  public syncCustomerBookings(_bookings?: unknown[]): void {
    this.emit();
  }

  public subscribe(listener: VisitNotificationListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  public clearForTests(): void {
    this.listeners.clear();
  }
}

export const pmsVisitNotificationBus = new PmsVisitNotificationBus();
