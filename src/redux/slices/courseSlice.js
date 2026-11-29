import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

export const fetchCourses = createAsyncThunk(
  "courses/fetchCourses",
  async (params = {}, { rejectWithValue }) => {
    try {
      const response = await api.get("/courses", { params });
      return response.data.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch courses."
      );
    }
  }
);

export const createCourse = createAsyncThunk(
  "courses/createCourse",
  async (courseData, { rejectWithValue }) => {
    try {
      const response = await api.post("/courses", courseData);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to create course."
      );
    }
  }
);

export const updateCourse = createAsyncThunk(
  "courses/updateCourse",
  async ({ id, courseData }, { rejectWithValue }) => {
    try {
      const response = await api.put(`/courses/${id}`, courseData);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to update course."
      );
    }
  }
);

export const deleteCourse = createAsyncThunk(
  "courses/deleteCourse",
  async (id, { rejectWithValue }) => {
    try {
      await api.delete(`/courses/${id}`);
      return id;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to delete course."
      );
    }
  }
);

export const fetchCourseLessons = createAsyncThunk(
  "courses/fetchCourseLessons",
  async (courseId, { rejectWithValue }) => {
    try {
      const response = await api.get(`/courses/${courseId}/lessons`);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || "Failed to fetch lessons.");
    }
  }
);

export const enrollInCourse = createAsyncThunk(
  "courses/enrollInCourse",
  async (courseId, { rejectWithValue }) => {
    try {
      const response = await api.post(`/courses/${courseId}/enroll`);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || "Failed to enroll in course.");
    }
  }
);

export const fetchMyEnrollments = createAsyncThunk(
  "courses/fetchMyEnrollments",
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get("/courses/my-enrollments");
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || "Failed to fetch enrollments.");
    }
  }
);

export const updateLessonProgress = createAsyncThunk(
  "courses/updateLessonProgress",
  async ({ courseId, lessonId }, { rejectWithValue }) => {
    try {
      const response = await api.post(`/courses/${courseId}/lessons/${lessonId}/progress`);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || "Failed to update progress.");
    }
  }
);

export const uploadCourseThumbnail = createAsyncThunk(
  "courses/uploadCourseThumbnail",
  async ({ courseId, file }, { rejectWithValue }) => {
    try {
      const form = new FormData();
      form.append("thumbnail", file);
      const response = await api.post(`/courses/${courseId}/thumbnail`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || "Failed to upload thumbnail.");
    }
  }
);

export const createCourseLesson = createAsyncThunk(
  "courses/createCourseLesson",
  async ({ courseId, lesson }, { rejectWithValue }) => {
    try {
      const response = await api.post(`/courses/${courseId}/lessons`, lesson);
      return { courseId, lesson: response.data.data };
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || "Failed to create lesson.");
    }
  }
);

export const updateCourseLesson = createAsyncThunk(
  "courses/updateCourseLesson",
  async ({ courseId, lessonId, lesson }, { rejectWithValue }) => {
    try {
      const response = await api.put(`/courses/${courseId}/lessons/${lessonId}`, lesson);
      return { courseId, lesson: response.data.data };
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || "Failed to update lesson.");
    }
  }
);

export const deleteCourseLesson = createAsyncThunk(
  "courses/deleteCourseLesson",
  async ({ courseId, lessonId }, { rejectWithValue }) => {
    try {
      await api.delete(`/courses/${courseId}/lessons/${lessonId}`);
      return lessonId;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || "Failed to delete lesson.");
    }
  }
);

const courseSlice = createSlice({
  name: "courses",
  initialState: {
    list: [],
    myEnrollments: [],
    lessons: [],
    loading: false,
    error: null,
    successMessage: null,
  },
  reducers: {
    clearCourseError: (state) => {
      state.error = null;
    },
    clearCourseSuccess: (state) => {
      state.successMessage = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCourses.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCourses.fulfilled, (state, action) => {
        state.loading = false;
        state.list = action.payload;
      })
      .addCase(fetchCourses.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(createCourse.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(createCourse.fulfilled, (state, action) => {
        state.loading = false;
        state.list.unshift(action.payload);
        state.successMessage = "Course created successfully";
      })
      .addCase(createCourse.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(updateCourse.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateCourse.fulfilled, (state, action) => {
        state.loading = false;
        const index = state.list.findIndex((c) => c._id === action.payload._id);
        if (index !== -1) state.list[index] = action.payload;
        state.successMessage = "Course updated successfully";
      })
      .addCase(updateCourse.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(deleteCourse.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(deleteCourse.fulfilled, (state, action) => {
        state.loading = false;
        state.list = state.list.filter((c) => c._id !== action.payload);
        state.successMessage = "Course deleted successfully";
      })
      .addCase(deleteCourse.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchCourseLessons.fulfilled, (state, action) => {
        state.lessons = action.payload;
      })
      .addCase(fetchCourseLessons.rejected, (state, action) => {
        state.error = action.payload;
      })
      .addCase(enrollInCourse.fulfilled, (state, action) => {
        const course = state.list.find((item) => item._id === action.payload.course);
        state.myEnrollments.unshift({
          ...action.payload,
          course: course || action.payload.course,
        });
        state.successMessage = "Enrolled successfully";
      })
      .addCase(enrollInCourse.rejected, (state, action) => {
        state.error = action.payload;
      })
      .addCase(fetchMyEnrollments.fulfilled, (state, action) => {
        state.myEnrollments = action.payload;
      })
      .addCase(fetchMyEnrollments.rejected, (state, action) => {
        state.error = action.payload;
      })
      .addCase(updateLessonProgress.fulfilled, (state, action) => {
        const index = state.myEnrollments.findIndex(
          (item) => String(item.course?._id || item.course) === String(action.payload.course)
        );
        if (index !== -1) state.myEnrollments[index] = action.payload;
        state.successMessage = "Lesson progress updated";
      })
      .addCase(updateLessonProgress.rejected, (state, action) => {
        state.error = action.payload;
      })
      .addCase(uploadCourseThumbnail.fulfilled, (state, action) => {
        const index = state.list.findIndex((item) => item._id === action.payload._id);
        if (index !== -1) state.list[index] = action.payload;
        state.successMessage = "Course thumbnail uploaded successfully";
      })
      .addCase(createCourseLesson.fulfilled, (state, action) => {
        state.lessons.push(action.payload.lesson);
        state.successMessage = "Lesson created successfully";
      })
      .addCase(createCourseLesson.rejected, (state, action) => {
        state.error = action.payload;
      })
      .addCase(updateCourseLesson.fulfilled, (state, action) => {
        const index = state.lessons.findIndex((item) => item._id === action.payload.lesson._id);
        if (index !== -1) state.lessons[index] = action.payload.lesson;
        state.successMessage = "Lesson updated successfully";
      })
      .addCase(updateCourseLesson.rejected, (state, action) => {
        state.error = action.payload;
      })
      .addCase(deleteCourseLesson.fulfilled, (state, action) => {
        state.lessons = state.lessons.filter((item) => item._id !== action.payload);
        state.successMessage = "Lesson deleted successfully";
      })
      .addCase(deleteCourseLesson.rejected, (state, action) => {
        state.error = action.payload;
      });
  },
});

export const { clearCourseError, clearCourseSuccess } = courseSlice.actions;

export default courseSlice.reducer;