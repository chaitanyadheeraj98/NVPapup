import axios, { AxiosError } from 'axios';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as yup from 'yup';
import { API_BASE_URL } from '../config'; // <-- added

interface SignupFormData {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

interface FormErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

// Input Field Component (reused from LoginPage)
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

const SignupPage = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState<SignupFormData>({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [isLoading, setIsLoading] = useState(false);

  // Define schema
  const signupSchema = yup.object().shape({
    fullName: yup.string().min(2, 'Full name must be at least 2 characters').required('Full name is required'),
    email: yup.string().email('Please enter a valid email address').required('Email is required'),
    password: yup.string().min(6, 'Password must be at least 6 characters').required('Password is required'),
    confirmPassword: yup.string()
      .oneOf([yup.ref('password')], 'Passwords do not match')
      .required('Please confirm your password'),
  });

  // Validate form data
  const validateForm = async (formData: SignupFormData) => {
    try {
      await signupSchema.validate(formData, { abortEarly: false });
      return {};
    } catch (err) {
      const errors: FormErrors = {};
      if (err instanceof yup.ValidationError && err.inner) {
        err.inner.forEach((e) => {
          if (e.path) {
            errors[e.path as keyof SignupFormData] = e.message;
          }
        });
      }
      return errors;
    }
  };

  const handleInputChange = (field: keyof SignupFormData) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, [field]: e.target.value }));
    
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();

    const formErrors = await validateForm(formData);
    setErrors(formErrors);

    if (Object.keys(formErrors).length > 0) return;

    // Sanitize user input before sending to backend
    const sanitizedData = {
      name: formData.fullName.trim().replace(/\s+/g, ' '),
      email: formData.email.trim().toLowerCase(),
      password: formData.password.trim()
    };

    setIsLoading(true);

    try {
      const response = await axios.post(
        `${API_BASE_URL}/api/auth/register`, // <-- updated
        sanitizedData
      );
      console.log(response.data); // Use response data if needed

      setIsLoading(false);
      alert('Account created successfully! Welcome to Papup!');
      navigate('/login');
    } catch (error) {
      setIsLoading(false);
      const err = error as AxiosError<{ message: string }>;
      if (err.response && err.response.data && err.response.data.message) {
        alert(err.response.data.message);
      } else {
        alert('Signup failed. Please try again.');
      }
    }
  };

  const handleGoogleSignup = () => {
    alert('Google sign-up functionality coming soon!');
  };

  const handleLoginRedirect = () => {
    navigate('/login');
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
                  Join Papup today — reflect freely and discover your inner voice.
                </p>
              </div>
            </div>

            {/* Right Side - Signup Form */}
            <div className="flex flex-col justify-center px-4 lg:px-8">
              <div className="max-w-md mx-auto w-full">
                
                {/* Signup Card */}
                <div className="bg-white rounded-lg shadow-lg p-8 mb-6">
                  <h2 className="text-2xl font-bold text-center text-gray-800 mb-6">
                    Create a new account
                  </h2>
                  
                  <form onSubmit={handleSignup} className="space-y-4">
                    <InputField
                      id="fullName"
                      type="text"
                      value={formData.fullName}
                      onChange={handleInputChange('fullName')}
                      placeholder="Full name"
                      error={errors.fullName}
                    />
                    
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
                    
                    <InputField
                      id="confirmPassword"
                      type="password"
                      value={formData.confirmPassword}
                      onChange={handleInputChange('confirmPassword')}
                      placeholder="Confirm password"
                      error={errors.confirmPassword}
                    />
                    
                    {/* Terms and Privacy Notice */}
                    <div className="text-xs text-gray-500 leading-relaxed mb-4">
                      By clicking Sign Up, you agree to our{' '}
                      <button
                        type="button"
                        className="text-blue-600 hover:text-blue-700 hover:underline"
                        onClick={() => alert('Terms of Service page coming soon!')}
                      >
                        Terms
                      </button>
                      {', '}
                      <button
                        type="button"
                        className="text-blue-600 hover:text-blue-700 hover:underline"
                        onClick={() => alert('Privacy Policy page coming soon!')}
                      >
                        Privacy Policy
                      </button>
                      {' and '}
                      <button
                        type="button"
                        className="text-blue-600 hover:text-blue-700 hover:underline"
                        onClick={() => alert('Cookies Policy page coming soon!')}
                      >
                        Cookies Policy
                      </button>
                      . You may receive SMS notifications from us and can opt out at any time.
                    </div>
                    
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full bg-green-600 text-white py-3 text-lg font-semibold rounded-lg hover:bg-green-700 focus:outline-none focus:ring-4 focus:ring-green-200 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isLoading ? (
                        <div className="flex items-center justify-center">
                          <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                          Creating account...
                        </div>
                      ) : (
                        'Sign Up'
                      )}
                    </button>
                  </form>
                  
                  <div className="flex items-center my-6">
                    <div className="flex-1 border-t border-gray-300"></div>
                    <div className="px-4 text-gray-500 text-sm">OR</div>
                    <div className="flex-1 border-t border-gray-300"></div>
                  </div>
                  
                  <button
                    onClick={handleGoogleSignup}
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
                    <span>Sign up with Google</span>
                  </button>
                </div>
                
                {/* Login Link */}
                <div className="text-center">
                  <p className="text-gray-600">
                    Already have an account?{' '}
                    <button
                      onClick={handleLoginRedirect}
                      className="text-blue-600 hover:text-blue-700 font-medium hover:underline"
                    >
                      Log in
                    </button>
                  </p>
                </div>
                
              </div>
            </div>
            
          </div>
        </div>
      </div>
    </div>
  );
};

export default SignupPage;