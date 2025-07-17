import { useState } from 'react';

interface LoginFormData {
  email: string;
  password: string;
}

interface FormErrors {
  email?: string;
  password?: string;
}

// Input Field Component
const InputField = ({ 
  id, 
  type, 
  value, 
  onChange, 
  placeholder, 
  error, 
  className = '' 
}: {
  id: string;
  type: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder: string;
  error?: string;
  className?: string;
}) => (
  <div className="mb-4">
    <input
      id={id}
      type={type}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={`w-full px-4 py-3 text-lg border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${error ? 'border-red-500' : ''} ${className}`}
    />
    {error && (
      <p className="text-red-500 text-sm mt-1">{error}</p>
    )}
  </div>
);

const LoginPage = () => {
  const [formData, setFormData] = useState<LoginFormData>({
    email: '',
    password: ''
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [isLoading, setIsLoading] = useState(false);

  const validateEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};

    if (!formData.email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!validateEmail(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    if (!formData.password.trim()) {
      newErrors.password = 'Password is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleInputChange = (field: keyof LoginFormData) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, [field]: e.target.value }));
    
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: undefined }));
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) return;

    setIsLoading(true);
    
    // Simulate API call
    setTimeout(() => {
      setIsLoading(false);
      alert('Login successful! Welcome to Papup Dashboard!');
      console.log('Login successful with:', formData.email);
      // For now, just show success message
      // In real app, you'd use: navigate('/dashboard');
    }, 1500);
  };

  const handleGoogleLogin = () => {
    alert('Google login functionality will be implemented soon!');
  };

  const handleForgotPassword = () => {
    alert('Forgot password functionality will be implemented soon!');
  };

  const handleCreateAccount = () => {
    alert('Create account functionality will be implemented soon!');
    // In real app, you'd use: navigate('/register');
  };

  return (
    <div className="min-h-screen bg-gray-100">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto">
          <div className="grid lg:grid-cols-2 gap-8 items-center min-h-screen lg:min-h-0">
            
            {/* Left Side - Branding */}
            <div className="flex flex-col justify-center px-4 lg:px-8">
              <div className="max-w-md mx-auto lg:mx-0">
                <h1 className="text-6xl lg:text-7xl font-bold text-blue-600 mb-4">
                  Papup
                </h1>
                <p className="text-xl lg:text-2xl text-gray-600 leading-relaxed">
                  Reflect, Write, Discover — your private AI journal awaits.
                </p>
              </div>
            </div>

            {/* Right Side - Login Form */}
            <div className="flex flex-col justify-center px-4 lg:px-8">
              <div className="max-w-md mx-auto w-full">
                
                {/* Login Card */}
                <div className="bg-white rounded-lg shadow-lg p-8 mb-6">
                  <form onSubmit={handleLogin} className="space-y-4">
                    <InputField
                      id="email"
                      type="email"
                      value={formData.email}
                      onChange={handleInputChange('email')}
                      placeholder="Email address"
                      error={errors.email}
                    />
                    
                    <InputField
                      id="password"
                      type="password"
                      value={formData.password}
                      onChange={handleInputChange('password')}
                      placeholder="Password"
                      error={errors.password}
                    />
                    
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full bg-blue-600 text-white py-3 text-lg font-semibold rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-200 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isLoading ? (
                        <div className="flex items-center justify-center">
                          <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                          Logging in...
                        </div>
                      ) : (
                        'Log In'
                      )}
                    </button>
                  </form>
                  
                  <div className="text-center mt-4">
                    <button
                      onClick={handleForgotPassword}
                      className="text-blue-600 hover:text-blue-700 text-sm font-medium hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  
                  <div className="flex items-center my-6">
                    <div className="flex-1 border-t border-gray-300"></div>
                    <div className="px-4 text-gray-500 text-sm">OR</div>
                    <div className="flex-1 border-t border-gray-300"></div>
                  </div>
                  
                  <button
                    onClick={handleGoogleLogin}
                    className="w-full bg-white border-2 border-gray-300 text-gray-700 py-3 text-lg font-semibold rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-4 focus:ring-gray-200 transition-all duration-200 flex items-center justify-center space-x-2"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    <span>Continue with Google</span>
                  </button>
                </div>
                
                {/* Create Account Button */}
                <div className="text-center">
                  <button
                    onClick={handleCreateAccount}
                    className="bg-green-600 text-white py-3 px-8 text-lg font-semibold rounded-lg hover:bg-green-700 focus:outline-none focus:ring-4 focus:ring-green-200 transition-all duration-200"
                  >
                    Create new account
                  </button>
                </div>
                
              </div>
            </div>
            
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
