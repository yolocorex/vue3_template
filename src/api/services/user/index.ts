import { http } from '@/api/http';
import type {
  RegisterAction,
  ResetPassword,
  SendEmailCode,
  LoginAction,
  CurrentProfileAction,
  AppInitResponse,
  ArticleCategory,
  UpdateUser,
  GetUsers,
  UpdateAvatar,
  UpdatePassword,
  UpdateEmail
} from './types';

// 获取用户信息和页面路由（如果未获取到用户信息表示未登录态返回公共路由，如果获取到了用户信息表示登录态返回角色路由）
export const getAppInitData = () =>
  http.get<AppInitResponse>({
    url: '/app/init',
    config: { ignoreLoading: false },
    customizeOpt: { autoCancelRequests: false }
  });

// 注册（withCredentials 允许服务端在注册即登录场景下发 HttpOnly Refresh Cookie）
export const register = (params: RegisterAction['Request']) =>
  http.post<RegisterAction['Response']>({
    url: '/auth/register',
    params,
    config: { withCredentials: true, skipAuthRefresh: true }
  });

// 发送邮箱验证码
export const sendEmailCode = (params: SendEmailCode['Request']) =>
  http.post({ url: '/auth/sendEmailCode', params, config: { skipAuthRefresh: true } });

// 重置密码
export const resetPassword = (params: ResetPassword['Request']) =>
  http.post({ url: '/auth/reset', params, config: { skipAuthRefresh: true } });

// 登录（短效 accessToken 在响应体返回，长效 refresh_token 由后端通过 HttpOnly Cookie 下发）
export const login = (params: LoginAction['Request']) =>
  http.post<LoginAction['Response']>({
    url: '/auth/login',
    params,
    config: { withCredentials: true, skipAuthRefresh: true }
  });

// 退出登录（需携带 Cookie 以便后端吊销服务端会话并清除 HttpOnly Refresh Cookie）
export const logout = () =>
  http.post({
    url: '/auth/logout',
    config: { withCredentials: true, skipAuthRefresh: true, silentError: true }
  });

// 获取当前登录用户信息（受保护接口示例，用于验证 Bearer 鉴权与并发 401 无感刷新）
export const getCurrentProfile = () =>
  http.get<CurrentProfileAction['Response']>({ url: '/user/profile' });

// 获取个人概览统计（与 getCurrentProfile 搭配演示并发 401 单飞刷新）
export const getProfileStats = () =>
  http.get<CurrentProfileAction['Response']>({ url: '/user/profile-stats' });

// 仅开发期 Mock 演示用：手动令服务端当前 Access Token 立即失效，保留 HttpOnly Refresh Cookie
export const mockExpireAccessToken = () =>
  http.post({
    url: '/auth/mock-expire',
    config: { withCredentials: true, skipAuthRefresh: true }
  });

// 修改用户头像
export const updateAvatar = (params: UpdateAvatar['Request']) =>
  http.post({ url: '/user/avatar', params, customizeOpt: { autoCancelRequests: false } });

// 修改用户基本信息
export const updateUser = (params: UpdateUser['Request']) =>
  http.put({ url: '/user/profile', params });

// 修改密码
export const updatePassword = (params: UpdatePassword['Request']) =>
  http.put({ url: '/user/password', params });

// 更换邮箱
export const updateEmail = (params: UpdateEmail['Request']) =>
  http.put({ url: '/user/email', params });

// 获取文章分类
export const getCategory = () => http.get<ArticleCategory['Response']>({ url: '/user/category' });

// 获取用户列表
export const getUsers = (params: GetUsers['Request']) =>
  http.get<GetUsers['Response']>({ url: '/user/list', params });

// 删除用户
export const deleteUser = (params: { ids: number[] }) =>
  http.delete({ url: '/user', params, customizeOpt: { useBodyForDelete: true } });

// 恢复删除用户
export const restoreUser = (params: { ids: number[] }) =>
  http.put({ url: '/user/restore', params });
