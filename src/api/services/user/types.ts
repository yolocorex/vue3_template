export type ComponentMap = {
  ArticleExplorer: (name: string) => Component;
  Notify: Component;
  LifeNotes: Component;
  Profile: Component;
  Favorites: Component;
  Dashboard: Component;
  Articles: Component;
  Users: Component;
  Tags: Component;
  Categories: Component;
};

export interface RouteItem {
  id: number;
  path: string;
  name: string;
  component: keyof ComponentMap;
  meta: {
    icon?: string;
    type: 'category' | 'header' | 'normal' | 'admin';
    title: string;
    categoryId?: number;
  };
  children?: RouteItem[];
}

export interface UserProfile {
  userId: number | null; // 用户 ID
  avatar: string; // 用户头像
  username: string; // 用户名
  role: number; // 用户权限
  email: string; // 用户邮箱
  banned: boolean; // 用户是否被禁言
  createdAt: string; // 用户注册时间
  deletedAt: string | null; // 用户注销时间
}

export interface RegisterAction {
  Request: {
    username: string;
    email: string;
    code: string;
    password: string;
  };
  Response: UserProfile;
}

export interface ResetPassword {
  Request: {
    email: string;
    code: string;
    password: string;
  };
}

export interface AppInitResponse {
  user: UserProfile | null;
  routes: RouteItem[];
}

export interface SendEmailCode {
  Request: {
    email: string;
    type: 'register' | 'reset' | 'update';
  };
}

export interface AuthUserSummary {
  id: number;
  username: string;
}

export interface LoginAction {
  Request: {
    username?: string;
    email?: string;
    password: string;
  };
  Response: {
    accessToken: string;
    expiresIn?: number;
    user: AuthUserSummary;
  };
}

export interface RefreshTokenAction {
  Response: {
    accessToken: string;
    expiresIn?: number;
    user?: AuthUserSummary;
  };
}

export interface CurrentProfileAction {
  Response: {
    id: number;
    username: string;
    role: string;
    serverTime: string;
    tokenPrefix: string;
  };
}

export interface ArticleCategory {
  Response: {
    id: number;
    name: string;
    url: string;
  };
}

/** 自助更新当前登录用户基础资料（严禁前端透传 userId / role / banned 等鉴权字段，身份由后端登录态解析） */
export interface UpdateUser {
  Request: {
    username?: string;
    avatar?: string;
  };
}

export interface GetUsers {
  Request: {
    pageNum: number;
    pageSize: number;
    username?: string;
    registerDate?: string;
    role?: number;
    banned?: boolean;
    isDeleted?: number;
  };
  Response: {
    list: (UserProfile & { id: number })[];
    total: number;
  };
}

export interface UpdateAvatar {
  Request: FormData;
}

export interface UpdatePassword {
  Request: {
    oldPassword: string;
    newPassword: string;
  };
}

export interface UpdateEmail {
  Request: {
    password: string;
    email: string;
    code: string;
  };
}
