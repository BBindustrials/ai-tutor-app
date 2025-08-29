export interface UserProfile {
  id: string;
  name: string;
  level: 'secondary' | 'undergraduate' | 'postgraduate' | 'researcher' | 'professional';
  country: string;
  state: string;
  created_at?: string;
}
