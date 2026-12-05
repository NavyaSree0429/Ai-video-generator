const mongoose = require('mongoose');
const Project = require('../models/Project');
const { successResponse, paginatedResponse, errorResponse } = require('../utils/apiResponse');
const devStore = require('../utils/devMemoryStore');

const inMemoryProjects = devStore.projects;

/**
 * Create a new video project
 * POST /api/v1/projects
 */
const createProject = async (req, res) => {
  try {
    const { title, description, language, projectType } = req.body;
    const userId = req.user._id || req.user.id;

    if (!title) {
      return errorResponse(res, 400, 'Project title is required.');
    }

    if (language && !['Telugu', 'English'].includes(language)) {
      return errorResponse(res, 400, 'Language must be either Telugu or English.');
    }

    if (projectType && !['text-to-video', 'image-to-video'].includes(projectType)) {
      return errorResponse(res, 400, 'Project type must be text-to-video or image-to-video.');
    }

    // 1. Primary: MongoDB mode
    if (mongoose.connection.readyState === 1) {
      const project = await Project.create({
        userId,
        title: title.trim(),
        description: description || '',
        language: language || 'English',
        projectType: projectType || 'text-to-video'
      });

      return successResponse(res, 201, 'Project created successfully', { project });
    }

    // 2. Fallback: In-memory mode
    const fakeId = new mongoose.Types.ObjectId().toString();
    const memProject = {
      _id: fakeId,
      userId,
      title: title.trim(),
      description: description || '',
      language: language || 'English',
      projectType: projectType || 'text-to-video',
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    inMemoryProjects.unshift(memProject);

    return successResponse(res, 201, 'Project created successfully (Dev Mode)', { project: memProject });
  } catch (error) {
    console.error('[Create Project Error]', error);
    return errorResponse(res, 500, error.message || 'Error creating project');
  }
};

/**
 * Get all user projects with pagination and optional filters
 * GET /api/v1/projects
 */
const getProjects = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 6, 1), 50);
    const skip = (page - 1) * limit;

    const { search, language, projectType, status } = req.query;

    // 1. Primary: MongoDB mode
    if (mongoose.connection.readyState === 1) {
      const query = { userId };
      if (language && language !== 'All') query.language = language;
      if (projectType && projectType !== 'All') query.projectType = projectType;
      if (status && status !== 'All') query.status = status;
      if (search && search.trim()) {
        const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        query.$or = [
          { title: { $regex: escaped, $options: 'i' } },
          { description: { $regex: escaped, $options: 'i' } }
        ];
      }

      const totalItems = await Project.countDocuments(query);
      const projects = await Project.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

      return paginatedResponse(res, 200, 'Projects retrieved successfully', projects, {
        page,
        limit,
        totalItems,
        totalPages: Math.ceil(totalItems / limit) || 1
      });
    }

    // 2. Fallback: In-memory mode
    let userProjects = inMemoryProjects.filter(
      (p) => p.userId.toString() === userId.toString()
    );

    if (language && language !== 'All') {
      userProjects = userProjects.filter((p) => p.language === language);
    }
    if (projectType && projectType !== 'All') {
      userProjects = userProjects.filter((p) => p.projectType === projectType);
    }
    if (status && status !== 'All') {
      userProjects = userProjects.filter((p) => p.status === status);
    }
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      userProjects = userProjects.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          (p.description && p.description.toLowerCase().includes(q))
      );
    }

    const totalItems = userProjects.length;
    const paginatedItems = userProjects.slice(skip, skip + limit);

    return paginatedResponse(res, 200, 'Projects retrieved successfully (Dev Mode)', paginatedItems, {
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit) || 1
    });
  } catch (error) {
    console.error('[Get Projects Error]', error);
    return errorResponse(res, 500, error.message || 'Error fetching projects');
  }
};

/**
 * Get project by ID
 * GET /api/v1/projects/:projectId
 */
const getProjectById = async (req, res) => {
  try {
    const { projectId } = req.params;
    const userId = req.user._id || req.user.id;

    if (mongoose.connection.readyState === 1) {
      const project = await Project.findOne({ _id: projectId, userId });
      if (!project) {
        return errorResponse(res, 404, 'Project not found.');
      }
      return successResponse(res, 200, 'Project retrieved', { project });
    }

    const memProject = inMemoryProjects.find(
      p => p._id.toString() === projectId.toString() && p.userId.toString() === userId.toString()
    );

    if (!memProject) {
      return errorResponse(res, 404, 'Project not found.');
    }

    return successResponse(res, 200, 'Project retrieved (Dev Mode)', { project: memProject });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error retrieving project');
  }
};

/**
 * Update project
 * PATCH /api/v1/projects/:projectId
 */
const updateProject = async (req, res) => {
  try {
    const { projectId } = req.params;
    const userId = req.user._id || req.user.id;
    const { title, description, language, projectType, status } = req.body;

    const updates = {};
    if (title !== undefined) updates.title = title.trim();
    if (description !== undefined) updates.description = description;
    if (language !== undefined) updates.language = language;
    if (projectType !== undefined) updates.projectType = projectType;
    if (status !== undefined) updates.status = status;

    if (mongoose.connection.readyState === 1) {
      const project = await Project.findOneAndUpdate(
        { _id: projectId, userId },
        { $set: updates },
        { new: true, runValidators: true }
      );

      if (!project) {
        return errorResponse(res, 404, 'Project not found.');
      }

      return successResponse(res, 200, 'Project updated successfully', { project });
    }

    const memProject = inMemoryProjects.find(
      p => p._id.toString() === projectId.toString() && p.userId.toString() === userId.toString()
    );

    if (!memProject) {
      return errorResponse(res, 404, 'Project not found.');
    }

    if (title !== undefined) memProject.title = title.trim();
    if (description !== undefined) memProject.description = description;
    if (language !== undefined) memProject.language = language;
    if (projectType !== undefined) memProject.projectType = projectType;
    if (status !== undefined) memProject.status = status;
    memProject.updatedAt = new Date().toISOString();

    return successResponse(res, 200, 'Project updated successfully (Dev Mode)', { project: memProject });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error updating project');
  }
};

/**
 * Delete project
 * DELETE /api/v1/projects/:projectId
 */
const deleteProject = async (req, res) => {
  try {
    const { projectId } = req.params;
    const userId = req.user._id || req.user.id;

    if (mongoose.connection.readyState === 1) {
      const project = await Project.findOneAndDelete({ _id: projectId, userId });
      if (!project) {
        return errorResponse(res, 404, 'Project not found.');
      }
      return successResponse(res, 200, 'Project deleted successfully');
    }

    const index = inMemoryProjects.findIndex(
      p => p._id.toString() === projectId.toString() && p.userId.toString() === userId.toString()
    );

    if (index === -1) {
      return errorResponse(res, 404, 'Project not found.');
    }

    inMemoryProjects.splice(index, 1);
    return successResponse(res, 200, 'Project deleted successfully (Dev Mode)');
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Error deleting project');
  }
};

module.exports = {
  createProject,
  getProjects,
  getProjectById,
  updateProject,
  deleteProject
};

