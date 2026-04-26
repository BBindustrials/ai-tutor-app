/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable no-restricted-globals */
/* eslint-disable react-hooks/exhaustive-deps */

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../services/supabase';
import { useSubscription } from '../hooks/useSubscription';
import SubscriptionModal from '../components/common/SubscriptionModal';
import './CourseRegistration.css';

interface Course {
  id: string;
  user_id: string;
  course_name: string;
  course_code: string;
  syllabus: string;
  lecturer_keywords: string[];
  slot_index: number;
  created_at: string;
  updated_at: string;
  usage_count: number;
  is_saving?: boolean;
  last_saved?: string;
}

interface UserPlan {
  plan_id: string;
  plan_name: string;
  courses_limit: number;
  courses_created: number;
  remaining_courses: number;
}

const CourseRegistration: React.FC = () => {
  const navigate = useNavigate();
  
  // Get user profile ID and subscription
  const [profileId, setProfileId] = useState<string>('');
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [subscriptionBlockingMessage, setSubscriptionBlockingMessage] = useState('');
  
  const { 
    remainingAttempts, 
    hasActiveSubscription,
    currentPlan,
    subscription,
    refreshSubscription
  } = useSubscription(profileId);
  
  // States
  const [courses, setCourses] = useState<Course[]>([]);
  const [userPlan, setUserPlan] = useState<UserPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [autoSaveStatus, setAutoSaveStatus] = useState<{ [key: string]: string }>({});
  
  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  
  // Form states
  const [courseName, setCourseName] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [syllabus, setSyllabus] = useState('');
  const [lecturerKeywords, setLecturerKeywords] = useState<string[]>([]);
  const [keywordInput, setKeywordInput] = useState('');
  const [syllabusCharCount, setSyllabusCharCount] = useState(0);
  
  // Auto-save draft for new/edit course
  const [draftCourse, setDraftCourse] = useState({
    course_name: '',
    course_code: '',
    syllabus: '',
    lecturer_keywords: [] as string[]
  });

  // Character limit constant
  const SYLLABUS_MAX_CHARS = 380;

  // Get profile ID on mount
  useEffect(() => {
    const getProfileId = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setProfileId(user.id);
      }
    };
    getProfileId();
  }, []);

  useEffect(() => {
    loadUserData();
    loadUserCourses();
    loadDraftFromStorage();
  }, []);

  // Auto-save draft to localStorage
  useEffect(() => {
    if (showAddModal && (courseName || courseCode || syllabus || lecturerKeywords.length > 0)) {
      const draft = {
        course_name: courseName,
        course_code: courseCode,
        syllabus: syllabus,
        lecturer_keywords: lecturerKeywords
      };
      localStorage.setItem('course_draft', JSON.stringify(draft));
      setDraftCourse(draft);
    }
  }, [courseName, courseCode, syllabus, lecturerKeywords, showAddModal]);

  // Update character count when syllabus changes
  useEffect(() => {
    setSyllabusCharCount(syllabus.length);
  }, [syllabus]);

  const loadDraftFromStorage = () => {
    const savedDraft = localStorage.getItem('course_draft');
    if (savedDraft) {
      const draft = JSON.parse(savedDraft);
      setDraftCourse(draft);
    }
  };

  const loadUserData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        navigate('/login');
        return;
      }

      // Get user profile
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (profileError) throw profileError;

      // Determine plan limits based on subscription plan from profiles table
      let planId = profile?.current_plan_id || 'free';
      let planName = 'FREE STARTER';
      let coursesLimit = 1;

      // Course limits based on subscription plan
      if (planId === 'exam_boost') {
        planName = 'EXAM BOOST';
        coursesLimit = 2;
      } else if (planId === 'course_master') {
        planName = 'COURSE MASTER';
        coursesLimit = 5;
      } else if (planId === 'exam_domination') {
        planName = 'EXAM DOMINATION';
        coursesLimit = 10;
      }

      setUserPlan({
        plan_id: planId,
        plan_name: planName,
        courses_limit: coursesLimit,
        courses_created: 0,
        remaining_courses: coursesLimit
      });

    } catch (err: any) {
      setError('Failed to load user data: ' + err.message);
    }
  };

  const loadUserCourses = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: courses, error: coursesError } = await supabase
        .from('courses')
        .select('*')
        .eq('user_id', user.id)
        .order('slot_index', { ascending: true });

      if (coursesError) throw coursesError;

      setCourses(courses || []);
      
      // Update user plan with actual course count
      if (userPlan) {
        setUserPlan({
          ...userPlan,
          courses_created: courses?.length || 0,
          remaining_courses: userPlan.courses_limit - (courses?.length || 0)
        });
      }

    } catch (err: any) {
      setError('Failed to load courses: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAddCourse = async () => {
    // Validation
    if (!courseName.trim()) {
      setError('Please enter course name');
      return;
    }
    if (!courseCode.trim()) {
      setError('Please enter course code');
      return;
    }
    if (syllabus.length > SYLLABUS_MAX_CHARS) {
      setError(`Course outline exceeds ${SYLLABUS_MAX_CHARS} character limit. Current: ${syllabus.length}/${SYLLABUS_MAX_CHARS}`);
      return;
    }

    // Check course limit based on subscription
    if (userPlan && courses.length >= userPlan.courses_limit) {
      setSubscriptionBlockingMessage(
        `You have reached your course limit (${userPlan.courses_limit} courses). 
         Your ${userPlan.plan_name} plan allows up to ${userPlan.courses_limit} courses. 
         Please upgrade to add more courses.`
      );
      setShowSubscriptionModal(true);
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      const newCourse = {
        user_id: user.id,
        course_name: courseName.trim(),
        course_code: courseCode.trim().toUpperCase(),
        syllabus: syllabus.trim() || null,
        lecturer_keywords: lecturerKeywords,
        slot_index: courses.length + 1,
        usage_count: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const { data, error: insertError } = await supabase
        .from('courses')
        .insert([newCourse])
        .select()
        .single();

      if (insertError) throw insertError;

      // Clear draft after successful save
      localStorage.removeItem('course_draft');
      
      setSuccess(`Course "${courseName}" added successfully!`);
      resetForm();
      setShowAddModal(false);
      await loadUserCourses();

      // Clear success message after 3 seconds
      setTimeout(() => setSuccess(''), 3000);

    } catch (err: any) {
      setError('Failed to add course: ' + err.message);
    }
  };

  const handleEditCourse = async () => {
    if (!editingCourse) return;

    // Validation for edit
    if (syllabus.length > SYLLABUS_MAX_CHARS) {
      setError(`Course outline exceeds ${SYLLABUS_MAX_CHARS} character limit. Current: ${syllabus.length}/${SYLLABUS_MAX_CHARS}`);
      return;
    }

    try {
      setAutoSaveStatus({ [editingCourse.id]: 'saving...' });
      
      const { error: updateError } = await supabase
        .from('courses')
        .update({
          course_name: courseName.trim(),
          course_code: courseCode.trim().toUpperCase(),
          syllabus: syllabus.trim() || null,
          lecturer_keywords: lecturerKeywords,
          updated_at: new Date().toISOString()
        })
        .eq('id', editingCourse.id);

      if (updateError) throw updateError;

      setAutoSaveStatus({ [editingCourse.id]: 'saved!' });
      setSuccess(`Course "${courseName}" updated successfully!`);
      
      setTimeout(() => {
        setAutoSaveStatus({});
      }, 2000);
      
      resetForm();
      setShowAddModal(false);
      setEditingCourse(null);
      await loadUserCourses();

      setTimeout(() => setSuccess(''), 3000);

    } catch (err: any) {
      setError('Failed to update course: ' + err.message);
      setAutoSaveStatus({});
    }
  };

  const autoSaveCourse = useCallback(async (courseId: string, updates: Partial<Course>) => {
    try {
      setAutoSaveStatus({ [courseId]: 'saving...' });
      
      const { error: updateError } = await supabase
        .from('courses')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('id', courseId);

      if (updateError) throw updateError;

      setAutoSaveStatus({ [courseId]: 'saved!' });
      
      setTimeout(() => {
        setAutoSaveStatus(prev => {
          const newState = { ...prev };
          delete newState[courseId];
          return newState;
        });
      }, 2000);
      
    } catch (err: any) {
      setAutoSaveStatus({ [courseId]: 'save failed' });
      console.error('Auto-save failed:', err);
    }
  }, []);

  const handleDeleteCourse = async (course: Course) => {
    if (!confirm(`Are you sure you want to delete "${course.course_name}"? This action cannot be undone.`)) {
      return;
    }

    try {
      const { error: deleteError } = await supabase
        .from('courses')
        .delete()
        .eq('id', course.id);

      if (deleteError) throw deleteError;

      setSuccess(`Course "${course.course_name}" deleted successfully!`);
      await loadUserCourses();

      // Reorder remaining courses
      const { data: remainingCourses } = await supabase
        .from('courses')
        .select('*')
        .eq('user_id', course.user_id)
        .order('created_at', { ascending: true });

      if (remainingCourses) {
        for (let i = 0; i < remainingCourses.length; i++) {
          await supabase
            .from('courses')
            .update({ slot_index: i + 1 })
            .eq('id', remainingCourses[i].id);
        }
      }

      setTimeout(() => setSuccess(''), 3000);

    } catch (err: any) {
      setError('Failed to delete course: ' + err.message);
    }
  };

  const handleSubscriptionSuccess = async () => {
    await refreshSubscription();
    setShowSubscriptionModal(false);
    await loadUserData();
    await loadUserCourses();
  };

  const resetForm = () => {
    setCourseName('');
    setCourseCode('');
    setSyllabus('');
    setLecturerKeywords([]);
    setKeywordInput('');
    setSyllabusCharCount(0);
  };

  const openEditModal = (course: Course) => {
    setEditingCourse(course);
    setCourseName(course.course_name);
    setCourseCode(course.course_code);
    setSyllabus(course.syllabus || '');
    setLecturerKeywords(course.lecturer_keywords || []);
    setSyllabusCharCount(course.syllabus?.length || 0);
    setShowAddModal(true);
  };

  const addKeyword = () => {
    if (keywordInput.trim() && !lecturerKeywords.includes(keywordInput.trim())) {
      setLecturerKeywords([...lecturerKeywords, keywordInput.trim()]);
      setKeywordInput('');
    }
  };

  const removeKeyword = (keyword: string) => {
    setLecturerKeywords(lecturerKeywords.filter(k => k !== keyword));
  };

  const restoreDraft = () => {
    if (draftCourse.course_name || draftCourse.course_code) {
      if (confirm('You have an unsaved draft. Would you like to restore it?')) {
        setCourseName(draftCourse.course_name);
        setCourseCode(draftCourse.course_code);
        setSyllabus(draftCourse.syllabus);
        setLecturerKeywords(draftCourse.lecturer_keywords);
        setSyllabusCharCount(draftCourse.syllabus.length);
      }
    }
  };

  const handleSyllabusChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    if (value.length <= SYLLABUS_MAX_CHARS) {
      setSyllabus(value);
      setError('');
    } else {
      setError(`Course outline cannot exceed ${SYLLABUS_MAX_CHARS} characters.`);
      setTimeout(() => setError(''), 3000);
    }
  };

  // Get plan color for styling
  const getPlanColor = () => {
    if (!userPlan) return '#2ecc71';
    switch (userPlan.plan_id) {
      case 'exam_boost': return '#3498db';
      case 'course_master': return '#e67e22';
      case 'exam_domination': return '#9b59b6';
      default: return '#2ecc71';
    }
  };

  if (loading) {
    return (
      <div className="course-registration-container">
        <div className="loading-wrapper">
          <div className="spinner"></div>
          <p>Loading your courses...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="course-registration-container">
      {/* Header */}
      <div className="courses-header">
        <button className="back-button" onClick={() => navigate('/dashboard')}>
          ← Back to Dashboard
        </button>
        <h1 className="courses-title">📚 My Courses</h1>
        <p className="courses-subtitle">
          Manage your courses - your subscription determines how many courses you can add
        </p>
      </div>

      {/* Subscription Status Card */}
      <div className="subscription-status-card">
        <div className="subscription-status-header">
          <span className="status-icon">📋</span>
          <div className="status-info">
            <div className="plan-name" style={{ color: getPlanColor() }}>
              {userPlan?.plan_name || 'FREE STARTER'}
            </div>
            <div className="attempts-info">
              <span className={`attempts-count ${remainingAttempts <= 2 ? 'warning' : ''}`}>
                📝 {remainingAttempts} Exam {remainingAttempts === 1 ? 'Attempt' : 'Attempts'} Left
              </span>
              {subscription?.expiresAt && subscription.daysRemaining && subscription.daysRemaining > 0 && (
                <span className="expiry-info">
                  ⏰ Expires in {subscription.daysRemaining} days
                </span>
              )}
            </div>
          </div>
          {(!hasActiveSubscription || remainingAttempts <= 2) && (
            <button 
              className="upgrade-subtle-btn"
              onClick={() => {
                setSubscriptionBlockingMessage('Upgrade your plan to get more exam attempts and increase your course limit!');
                setShowSubscriptionModal(true);
              }}
            >
              Upgrade Plan →
            </button>
          )}
        </div>
      </div>

      {/* Plan Info Card */}
      {userPlan && (
        <div className="plan-info-card">
          <div className="plan-info-header">
            <span className="plan-badge" style={{ backgroundColor: getPlanColor() }}>
              {userPlan.plan_name}
            </span>
            <span className="course-limit">
              📚 {userPlan.courses_created} / {userPlan.courses_limit} Courses Used
            </span>
          </div>
          <div className="plan-progress">
            <div 
              className="plan-progress-bar"
              style={{ 
                width: `${(userPlan.courses_created / userPlan.courses_limit) * 100}%`,
                backgroundColor: getPlanColor()
              }}
            />
          </div>
          {userPlan.remaining_courses === 0 && (
            <div className="upgrade-warning">
              <span>⚠️ You've reached your course limit ({userPlan.courses_limit} courses). </span>
              <button onClick={() => {
                setSubscriptionBlockingMessage(`Your ${userPlan.plan_name} plan allows up to ${userPlan.courses_limit} courses. Upgrade to add more courses!`);
                setShowSubscriptionModal(true);
              }}>
                Upgrade Plan
              </button>
            </div>
          )}
          {userPlan.remaining_courses > 0 && (
            <div className="courses-remaining-info">
              ✨ You can add {userPlan.remaining_courses} more course{userPlan.remaining_courses !== 1 ? 's' : ''}
            </div>
          )}
        </div>
      )}

      {/* Error/Success Messages */}
      {error && (
        <div className="message-alert error">
          <span className="alert-icon">❌</span>
          <span className="alert-text">{error}</span>
          <button className="close-alert" onClick={() => setError('')}>×</button>
        </div>
      )}
      {success && (
        <div className="message-alert success">
          <span className="alert-icon">✅</span>
          <span className="alert-text">{success}</span>
          <button className="close-alert" onClick={() => setSuccess('')}>×</button>
        </div>
      )}

      {/* Add Course Button */}
      <div className="add-course-section">
        <button 
          className="add-course-btn"
          onClick={() => {
            resetForm();
            setEditingCourse(null);
            setShowAddModal(true);
            restoreDraft();
          }}
          disabled={userPlan?.remaining_courses === 0}
        >
          + Add New Course
        </button>
        {userPlan?.remaining_courses === 0 && (
          <p className="limit-reached-note">
            Course limit reached. <button onClick={() => {
              setSubscriptionBlockingMessage(`Your ${userPlan.plan_name} plan allows up to ${userPlan.courses_limit} courses. Upgrade to add more!`);
              setShowSubscriptionModal(true);
            }}>Upgrade</button> to add more courses.
          </p>
        )}
      </div>

      {/* Courses Grid */}
      {courses.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📖</div>
          <h3>No Courses Yet</h3>
          <p>Add your first course to start practicing with AI-powered exams</p>
          <p className="empty-subtext">
            Your {userPlan?.plan_name || 'FREE STARTER'} plan allows up to {userPlan?.courses_limit || 1} course{userPlan?.courses_limit !== 1 ? 's' : ''}
          </p>
          <button 
            className="empty-state-btn"
            onClick={() => setShowAddModal(true)}
          >
            Add Your First Course
          </button>
        </div>
      ) : (
        <div className="courses-grid">
          {courses.map((course) => (
            <div key={course.id} className="course-card">
              <div className="course-card-header">
                <div className="course-number">#{course.slot_index}</div>
                <div className="course-actions">
                  {autoSaveStatus[course.id] && (
                    <span className="auto-save-status">{autoSaveStatus[course.id]}</span>
                  )}
                  <button 
                    className="action-btn edit"
                    onClick={() => openEditModal(course)}
                    title="Edit Course"
                  >
                    ✏️
                  </button>
                  <button 
                    className="action-btn delete"
                    onClick={() => handleDeleteCourse(course)}
                    title="Delete Course"
                  >
                    🗑️
                  </button>
                </div>
              </div>
              
              <div className="course-info">
                <h3 className="course-name">{course.course_name}</h3>
                <p className="course-code">{course.course_code}</p>
                {course.syllabus && (
                  <div className="course-syllabus">
                    <strong>📋 Syllabus:</strong>
                    <p>{course.syllabus}</p>
                  </div>
                )}
                {course.lecturer_keywords && course.lecturer_keywords.length > 0 && (
                  <div className="course-keywords">
                    <strong>🔑 Lecturer Keywords:</strong>
                    <div className="keywords-list">
                      {course.lecturer_keywords.map((keyword, i) => (
                        <span key={i} className="keyword-tag">{keyword}</span>
                      ))}
                    </div>
                  </div>
                )}
                <div className="course-stats">
                  <span className="stat">
                    📊 {course.usage_count || 0} exams taken
                  </span>
                  <span className="stat">
                    📅 Added {new Date(course.created_at).toLocaleDateString()}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Course Modal */}
      {showAddModal && (
        <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingCourse ? 'Edit Course' : 'Add New Course'}</h2>
              <button className="close-modal" onClick={() => setShowAddModal(false)}>×</button>
            </div>
            
            <div className="modal-body">
              <div className="form-group">
                <label>Course Name *</label>
                <input
                  type="text"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="e.g., Introduction to Computer Science"
                  className="form-input"
                />
              </div>
              
              <div className="form-group">
                <label>Course Code *</label>
                <input
                  type="text"
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  placeholder="e.g., CSC 101"
                  className="form-input"
                />
              </div>
              
              <div className="form-group">
                <label>Course Outline / Syllabus</label>
                <div className="syllabus-instructions">
                  <div className="instruction-banner">
                    <span className="instruction-icon">ℹ️</span>
                    <span className="instruction-text">
                      <strong>Instructions:</strong> Separate each topic with a comma. 
                      Example: "Introduction to Programming, Variables and Data Types, Control Structures, Functions, Arrays"
                    </span>
                  </div>
                  <textarea
                    value={syllabus}
                    onChange={handleSyllabusChange}
                    placeholder="Enter your course topics separated by commas. Example: Topic 1, Topic 2, Topic 3, Topic 4"
                    className="form-textarea"
                    rows={4}
                  />
                  <div className={`char-counter ${syllabusCharCount >= SYLLABUS_MAX_CHARS ? 'warning' : ''}`}>
                    <span className="char-count">
                      {syllabusCharCount} / {SYLLABUS_MAX_CHARS} characters
                    </span>
                    {syllabusCharCount >= SYLLABUS_MAX_CHARS && (
                      <span className="char-warning">⚠️ Character limit reached</span>
                    )}
                  </div>
                  <small className="form-hint">
                    <strong>Tip:</strong> Enter each topic separated by a comma. Our AI will use these topics to generate relevant exam questions.
                  </small>
                </div>
              </div>
              
              <div className="form-group">
                <label>Lecturer's Keywords / Favorite Terms</label>
                <div className="keyword-input-group">
                  <input
                    type="text"
                    value={keywordInput}
                    onChange={(e) => setKeywordInput(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && addKeyword()}
                    placeholder="e.g., Algorithms, Data Structures, OOP"
                    className="form-input"
                  />
                  <button type="button" onClick={addKeyword} className="add-keyword-btn">
                    Add
                  </button>
                </div>
                {lecturerKeywords.length > 0 && (
                  <div className="keywords-preview">
                    {lecturerKeywords.map((keyword, i) => (
                      <span key={i} className="keyword-badge">
                        {keyword}
                        <button onClick={() => removeKeyword(keyword)}>×</button>
                      </span>
                    ))}
                  </div>
                )}
                <small className="form-hint">
                  Add keywords your lecturer frequently uses in exams. This helps our AI generate relevant questions.
                </small>
              </div>
            </div>
            
            <div className="modal-footer">
              <button className="cancel-btn" onClick={() => setShowAddModal(false)}>
                Cancel
              </button>
              <button 
                className="submit-btn" 
                onClick={editingCourse ? handleEditCourse : handleAddCourse}
              >
                {editingCourse ? 'Update Course' : 'Add Course'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subscription Modal */}
      <SubscriptionModal
        isOpen={showSubscriptionModal}
        onClose={() => setShowSubscriptionModal(false)}
        onSubscriptionSuccess={handleSubscriptionSuccess}
        requiredAction="feature"
        message={subscriptionBlockingMessage}
      />
    </div>
  );
};

export default CourseRegistration;