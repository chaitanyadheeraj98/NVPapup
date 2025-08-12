export const logout = (navigate: (p: string) => void) => {
  localStorage.removeItem('papup_token');
  localStorage.removeItem('papup_user');
  navigate('/login');
};