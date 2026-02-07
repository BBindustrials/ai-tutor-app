// services/flutterwaveService.ts
declare global {
  interface Window {
    FlutterwaveCheckout: any;
  }
}

export interface FlutterwaveConfig {
  public_key: string;
  tx_ref: string;
  amount: number;
  currency: string;
  payment_options?: string;
  customer: {
    email: string;
    name: string;
    phone_number?: string;
  };
  customizations: {
    title: string;
    description: string;
    logo?: string;
  };
  meta?: Record<string, any>;
  callback: (response: any) => void;
  onclose: () => void;
}

export class FlutterwaveService {
  private static isScriptLoaded = false;
  private static loadingPromise: Promise<void> | null = null;

  static async loadScript(): Promise<void> {
    if (this.isScriptLoaded) return;
    
    if (this.loadingPromise) {
      return this.loadingPromise;
    }

    this.loadingPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.flutterwave.com/v3.js';
      script.async = true;
      
      script.onload = () => {
        this.isScriptLoaded = true;
        resolve();
      };
      
      script.onerror = () => {
        reject(new Error('Failed to load Flutterwave script'));
      };
      
      document.body.appendChild(script);
    });

    return this.loadingPromise;
  }

  static async initializePayment(config: FlutterwaveConfig): Promise<void> {
    try {
      await this.loadScript();
      
      if (window.FlutterwaveCheckout) {
        window.FlutterwaveCheckout({
          ...config,
          payment_options: config.payment_options || 'card, banktransfer, ussd, mobilemoney'
        });
      } else {
        throw new Error('Flutterwave checkout not available');
      }
    } catch (error) {
      console.error('Error initializing Flutterwave:', error);
      throw error;
    }
  }
}